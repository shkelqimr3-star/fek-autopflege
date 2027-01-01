import { checkAppointment } from "@/lib/appointment-guard";
import { boundedJson, requestError, RequestError } from "@/lib/request-security";
import { QUOTE_PENDING, QUOTE_DONE, QUOTE_REJECTED } from "@/lib/online-request";
import { allocateOrderNumber } from "@/lib/order-number";
import { storedBookingDate } from "@/lib/booking-time";
import { SLOT_MINUTES } from "@/lib/availability";
import type { Prisma, PortalRequest } from "@prisma/client";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_NAME, readSession } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireApprover() {
  const user = await readSession(cookies().get(COOKIE_NAME)?.value);
  if (!user) {
    return { error: NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 }) };
  }
  if (user.role !== "ADMIN" && user.role !== "MECHANIC") {
    return { error: NextResponse.json({ error: "Keine Berechtigung für Terminanfragen." }, { status: 403 }) };
  }
  return { user };
}

function appointmentTimes(request: PortalRequest) {
  const startsAt = storedBookingDate(request.preferredDate, request.preferredTime);
  if (!startsAt) throw new RequestError("Wunschtermin ist ungültig. Bitte den Kunden kontaktieren.");
  if (startsAt.getTime() <= Date.now()) throw new RequestError("Der Wunschtermin ist verstrichen. Bitte einen neuen Termin vereinbaren.", 409);
  return { startsAt, endsAt: new Date(startsAt.getTime() + SLOT_MINUTES * 60_000) };
}

const normalized = (s:string) => s.normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase("de-DE");
const modelKey = (s:string) => normalized(s).replace(/[ -]/g,"");
const phoneKey = (s:string) => s.replace(/[^\d+]/g,"").replace(/^(?:\+49|0049)/,"0");
class VehicleChoice extends Error {
  constructor(readonly options: {id:string;label:string}[]) { super("Bitte das Fahrzeug vor der Bestätigung zuordnen."); }
}

async function createCustomerVehicleAppointment(db: Prisma.TransactionClient, request: PortalRequest, selectedId?: string) {
  const { startsAt, endsAt } = appointmentTimes(request);
  const appointmentStatus = "BESTAETIGT";
  await checkAppointment(db, startsAt, endsAt, appointmentStatus);
  const phone = phoneKey(request.phone);
  // Compare legacy formatting without rewriting a customer's original contact details.
  const matches = await db.$queryRaw<{id:string;name:string;phone:string;email:string|null}[]>`
    SELECT id, name, phone, email FROM "Customer"
    WHERE regexp_replace(regexp_replace(phone, '[^0-9+]', '', 'g'), '^([+]49|0049)', '0') = ${phone}
       OR (email IS NOT NULL AND trim(email) <> '' AND lower(trim(email)) = lower(${request.email || ""}))
    LIMIT 2`;
  const customerConflict = new RequestError("Kontaktdaten oder Name stimmen nicht eindeutig überein. Bitte die Kundenzuordnung prüfen.",409);
  if (matches.length > 1) throw customerConflict;
  let customer = matches[0];
  if (customer && (normalized(customer.name) !== normalized(request.customerName) ||
      (customer.phone && phoneKey(customer.phone) !== phone) ||
      (customer.email && request.email && normalized(customer.email) !== normalized(request.email)))) {
    throw customerConflict;
  }

  const plate = request.licensePlate.trim();
  const vehicleConflict = new RequestError("Fahrzeugdaten stimmen nicht eindeutig überein. Bitte die Zuordnung prüfen.",409);
  const plateKey = plate.toUpperCase().replace(/[ -]/g,"");
  const plateMatches = plate ? await db.$queryRaw<{id:string;customerId:string;brand:string;model:string}[]>`
    SELECT id, "customerId", brand, model FROM "Vehicle"
    WHERE upper(translate("licensePlate", ' -', '')) = ${plateKey}
    LIMIT 2` : [];
  if (plateMatches.length > 1) throw vehicleConflict;
  let vehicle: (typeof plateMatches)[number] | null = plateMatches[0] ?? null;
  const sameModel = (v:{brand:string;model:string}) =>
    modelKey(v.brand) === modelKey(request.vehicleBrand) && modelKey(v.model) === modelKey(request.vehicleModel);
  if (vehicle && (!customer || vehicle.customerId !== customer.id || !sameModel(vehicle))) throw vehicleConflict;

  // A plate-less request cannot establish identity, even with one matching model.
  // Re-read the candidates in this transaction before accepting a manual choice.
  if (!vehicle && customer) {
    const owned = await db.vehicle.findMany({where:{customerId:customer.id}});
    const candidates = owned.filter(v => sameModel(v) && (!plate || /^(ANFRAGE-|NEU-)/.test(v.licensePlate)));
    if (selectedId) {
      vehicle = candidates.find(v => v.id === selectedId) ?? null;
      if (!vehicle) throw vehicleConflict;
      if (plate) vehicle = await db.vehicle.update({where:{id:vehicle.id},data:{licensePlate:plate}});
    } else if (candidates.length) {
      throw new VehicleChoice(candidates.map(v => ({
        id:v.id, label:[v.brand, v.model, /^(ANFRAGE-|NEU-)/.test(v.licensePlate) ? "Kennzeichen offen" : v.licensePlate,
          v.year, v.vin ? "FIN …"+v.vin.slice(-4) : ""].filter(Boolean).join(" · ")
      })));
    }
  } else if (selectedId) throw vehicleConflict;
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
        licensePlate: plate || `ANFRAGE-${request.id}`,
        vin: "",
        mileage: request.mileage ?? null,
        engine: "",
        year: null,
        fuelType: "unbekannt",
        tuvDate: null,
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
    const permission = await requireApprover();
    if (permission.error) return permission.error;

    const body = await boundedJson(request, 4096);
    const { id, action, vehicleId } = body;
    if (permission.user.role === "MECHANIC" && action !== "confirm") {
      throw new RequestError("Die Werkstatt darf nur Terminanfragen bestätigen.",403);
    }
    if (vehicleId !== undefined && (typeof vehicleId !== "string" || !vehicleId.trim() || vehicleId.length>128)) {
      throw new RequestError("Ungültige Fahrzeugauswahl.");
    }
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
      const { customer, vehicle } = await createCustomerVehicleAppointment(tx, bookingRequest, vehicleId);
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
            mechanicNotes: "Aus einer Online-Terminanfrage erstellt.",
            status: "GEPLANT",
            photoBefore: "",
            photoAfter: ""
          }
        });
      }
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ ok: true });
  } catch(e) {
    if (e instanceof VehicleChoice) {
      return NextResponse.json({error:e.message,vehicles:e.options},{status:409,headers:{"Cache-Control":"private, no-store"}});
    }
    if ((e as {code?:string})?.code === "P2002" || (e as {code?:string})?.code === "P2034") {
      return requestError(new RequestError("Gleichzeitige Änderung. Bitte aktualisieren und erneut versuchen.", 409));
    }
    return requestError(e);
  }
}
