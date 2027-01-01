import { checkOpeningHours } from "@/lib/appointment-guard";
import { SLOT_MINUTES } from "@/lib/availability";
import { recordRetryId, validRetryKey } from "@/lib/record-retry";
import { bookingServiceLabel, bookingServiceSelection, isBookingService } from "@/lib/booking-services";
import { QUOTE_PENDING } from "@/lib/online-request";
import { MAX_BOOKING_BODY } from "@/lib/booking-photos";
import { bookingPhotos } from "@/lib/booking-photo-validation";
import { berlinBookingDate } from "@/lib/booking-time";
import { boundedJson, rateLimit, clientKey, requestError, RequestError } from "@/lib/request-security";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
  await rateLimit("booking:"+clientKey(request),8,900);
  const body=await boundedJson(request,MAX_BOOKING_BODY);
  const limits:Record<string,number>={customerName:120,phone:40,whatsapp:40,email:254,vehicleBrand:80,vehicleModel:80,licensePlate:20,serviceType:80,preferredDate:10,preferredTime:5,message:2000};
  for(const [key,max] of Object.entries(limits))if(body[key]!==undefined&&(typeof body[key]!=="string"||body[key].length>max))throw new RequestError("Ungültiges Feld: "+key);
  if(!/^[+0-9 ()/-]{6,40}$/.test(body.phone||"") || body.phone.replace(/\D/g,"").length<6 || (body.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)))throw new RequestError("Ungültige Kontaktdaten.");
  if(body.kind!==undefined&&body.kind!=="appointment"&&body.kind!=="quote")throw new RequestError("Ungültige Anfrageart.");
  const quote=body.kind==="quote";
  if(quote && (body.preferredDate||body.preferredTime))throw new RequestError("Ein Kostenvoranschlag benötigt keinen Termin.");
  const preferredDate=quote?null:berlinBookingDate(body.preferredDate||"",body.preferredTime||"");
  const selection=body.services===undefined?(isBookingService(body.serviceType)?[body.serviceType]:null):bookingServiceSelection(body.services);
  if(!selection||(!quote&&!preferredDate))throw new RequestError("Ungültiger Termin oder Service. Bitte eine eindeutige Uhrzeit wählen.");
  const rawMileage = body.mileage;
  const mileage = rawMileage == null || rawMileage === "" ? null :
    typeof rawMileage === "number" || (typeof rawMileage === "string" && /^\d+$/.test(rawMileage)) ? Number(rawMileage) : NaN;
  if(mileage !== null && (!Number.isSafeInteger(mileage)||mileage<0||mileage>2000000))throw new RequestError("Ungültiger Kilometerstand.");

  const required = ["customerName", "phone", "vehicleBrand", "vehicleModel", ...(quote?["message"]:["preferredDate", "preferredTime"])];
  const missing = required.some((field) => !String(body[field] || "").trim());
  if (missing) {
    return NextResponse.json({ error: "Bitte alle Pflichtfelder ausfüllen." }, { status: 400 });
  }

  if (body.gdprConsent !== true) return NextResponse.json({ error: "Bitte bestätigen Sie den Datenschutz." }, { status: 400 });
  const key = request.headers.get("Idempotency-Key");
  if (key !== null && !validRetryKey(key)) throw new RequestError("Ungültige Vorgangsnummer.");
  const photos = bookingPhotos(body.photos);
  const serviceType = bookingServiceLabel(selection);
  const data = {
    customerName: String(body.customerName || "").trim(),
    phone: String(body.phone || "").trim(),
    whatsapp: String(body.whatsapp || body.phone || "").trim(),
    email: String(body.email || "").trim(),
    preferredDate,
    preferredTime: quote?null:String(body.preferredTime || "").trim(),
    serviceType,
    message: String(body.message || "").trim(),
    gdprConsent: Boolean(body.gdprConsent),
    vehicleBrand: String(body.vehicleBrand || "").trim(),
    vehicleModel: String(body.vehicleModel || "").trim(),
    licensePlate: String(body.licensePlate || "").trim(),
    mileage,
    photos: JSON.stringify(photos),
    status: quote?QUOTE_PENDING:"ANGEFRAGT"
  };
  // Only the same form and the same validated request can replay a receipt.
  // Never update a request that the workshop may already have processed.
  const id = key ? recordRetryId("public","portalRequest",key,{payload:JSON.stringify(data)}) : undefined;
  const db = getDb();
  const receipt = () => db.portalRequest.findUnique({where:{id},select:{id:true}});
  if (id && await receipt()) return NextResponse.json({id});
  if (preferredDate && preferredDate.getTime() <= Date.now()) throw new RequestError("Bitte einen Termin in der Zukunft wählen.");
  if (preferredDate) await checkOpeningHours(db, preferredDate, new Date(preferredDate.getTime() + SLOT_MINUTES * 60_000));
  if (photos.length) await rateLimit("booking-photo:"+clientKey(request),3,900);
  try {
    const saved = await db.portalRequest.create({data:{...data, ...(id ? {id} : {})},select:{id:true}});
    return NextResponse.json({id:saved.id});
  } catch (error) {
    if (id && (error as {code?:string})?.code === "P2002" && await receipt()) {
      return NextResponse.json({id});
    }
    throw error;
  }
  } catch(e) { return requestError(e); }
}
