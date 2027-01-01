import { checkAppointment } from "@/lib/appointment-guard";
import { boundedJson, requestError, RequestError } from "@/lib/request-security";
import { QUOTE_PENDING, QUOTE_DONE, QUOTE_REJECTED } from "@/lib/online-request";
import { allocateOrderNumber } from "@/lib/order-number";
import { storedBookingDate } from "@/lib/booking-time";
import type { Prisma } from "@prisma/client";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_NAME, readSession } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireAdmin() {
  const user = await readSession(cookies().get(COOKIE_NAME)?.value);
  if (!user) {
    return { error: NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 }) };
  }
  if (user.role !== "ADMIN") {
    return { error: NextResponse.json({ error: "Nur Admins koennen Terminanfragen bearbeiten." }, { status: 403 }) };
  }
  return { user };
}

function appointmentTimes(request: any) {
  const startsAt = storedBookingDate(request.preferredDate, request.preferredTime);
  if (!startsAt) throw new RequestError("Wunschtermin ist ungültig. Bitte den Kunden kontaktieren.");
  return { startsAt, endsAt: new Date(startsAt.getTime() + 60 * 60 * 1000) };
}

async function createCustomerVehicleAppointment(db: any, request: any, appointmentStatus: string) {
  const { startsAt, endsAt } = appointmentTimes(request);
  await checkAppointment(db, startsAt, endsAt, appointmentStatus);
  const contactMatches: Record<string, string>[] = [{ phone: request.phone }];
  if (request.email) contactMatches.push({ email: request.email });
  const matches = await db.customer.findMany({ where: { OR: contactMatches }, take: 2 });
  if (matches.length > 1) throw new RequestError("Kontaktdaten passen zu mehreren Kunden. Bitte Zuordnung prüfen.", 409);
  let customer = matches[0];
  let vehicle = request.licensePlate ? await db.vehicle.findUnique({ where: { licensePlate: request.licensePlate } }) : null;
  if (vehicle && (!customer || vehicle.customerId !== customer.id)) {
    throw new RequestError("Kennzeichen gehört zu einem anderen Kunden. Bitte Zuordnung prüfen.", 409);
  }
  if (!customer) {
    customer = await db.customer.create({
      data: {
        name: request.customerName,
        phone: request.phone,
        whatsapp: request.whatsapp || request.phone,
        email: request.email || "",
        address: "",
        notes: request.message || "",
        gdprConsent: request.gdprConsent
      }
    });
  }

  if (!vehicle) {
    vehicle = await db.vehicle.create({
      data: {
        customerId: customer.id,
        brand: request.vehicleBrand,
        model: request.vehicleModel,
        licensePlate: request.licensePlate || `ANFRAGE-${request.id}`,
        vin: "",
        mileage: Number(request.mileage || 0),
        engine: "",
        year: new Date().getFullYear(),
        fuelType: "unbekannt",
        tuvDate: new Date(),
        notes: request.message || ""
      }
    });
  }
  const appointment = await db.appointment.create({
    data: {
      customerId: customer.id,
      vehicleId: vehicle.id,
      startsAt,
      endsAt,
      title: request.serviceType || "Werkstatttermin",
      notes: request.message || "",
      status: appointmentStatus
    }
  });
  return { customer, vehicle, appointment };
}

export async function PATCH(request: Request) {
  try {
    const permission = await requireAdmin();
    if (permission.error) return permission.error;

    const body = await boundedJson(request, 4096);
    const { id, action } = body;
    if (typeof id !== "string" || !id.trim() || id.length > 128 ||
        typeof action !== "string" || !["confirm", "reject", "convert", "quote-done", "quote-reject"].includes(action)) {
      throw new RequestError("Ungültige Aktion.");
    }

    const db = getDb();
    await db.$transaction(async (tx: Prisma.TransactionClient) => {
      // A conflict rolls back the claim along with all related writes.
      const quote=action==="quote-done"||action==="quote-reject";
      const status = quote?(action==="quote-done"?QUOTE_DONE:QUOTE_REJECTED):action === "reject" ? "ABGELEHNT" : action === "confirm" ? "BESTAETIGT" : "KONVERTIERT";
      const claimed = await tx.portalRequest.updateMany({
        where: { id, status: quote?QUOTE_PENDING:"ANGEFRAGT" }, data: { status }
      });
      if (claimed.count !== 1) {
        const exists = await tx.portalRequest.findUnique({ where: { id }, select: { id: true } });
        throw new RequestError(exists ? "Terminanfrage wurde bereits bearbeitet." : "Terminanfrage nicht gefunden.", exists ? 409 : 404);
      }
      if (quote || action === "reject") return;

      const bookingRequest = await tx.portalRequest.findUniqueOrThrow({ where: { id } });
      const { customer, vehicle } = await createCustomerVehicleAppointment(tx, bookingRequest, "BESTAETIGT");
      if (action === "convert") {
        await tx.workOrder.create({
          data: {
            number: await allocateOrderNumber(tx),
            customerId: customer.id,
            vehicleId: vehicle.id,
            customerComplaint: [bookingRequest.serviceType, bookingRequest.message].filter(Boolean).join(" - ") || "Terminanfrage",
            diagnosis: "",
            workPerformed: "",
            laborHours: 0,
            mechanicNotes: "Aus oeffentlicher Terminanfrage erstellt.",
            status: "GEPLANT",
            photoBefore: "",
            photoAfter: ""
          }
        });
      }
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ ok: true });
  } catch(e) {
    if ((e as {code?:string})?.code === "P2002" || (e as {code?:string})?.code === "P2034") {
      return requestError(new RequestError("Gleichzeitige Änderung. Bitte aktualisieren und erneut versuchen.", 409));
    }
    return requestError(e);
  }
}
