import { boundedJson, rateLimit, clientKey, requestError, RequestError } from "@/lib/request-security";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const serviceTypes = new Set([
  "Fahrzeugpolitur",
  "Keramikversiegelung",
  "KFZ-Service",
  "Ölwechsel",
  "Reifenwechsel",
  "Bremsen",
  "Batterie",
  "Klimaanlage",
  "Fehlerdiagnose",
  "Ölservice",
  "Bremsen",
  "Diagnose",
  "Inspektion",
  "TÜV Vorbereitung",
  "Reifenwechsel",
  "Klimaservice",
  "Sonstiges"
]);

function asPreferredDate(date?: string, time?: string) {
  if (!date) return null;
  const value = `${date}T${time || "09:00"}`;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function POST(request: Request) {
  try {
  await rateLimit("booking:"+clientKey(request),8,900);
  const body=await boundedJson(request,16384);
  const limits:Record<string,number>={customerName:120,phone:40,whatsapp:40,email:254,vehicleBrand:80,vehicleModel:80,licensePlate:20,serviceType:80,preferredDate:10,preferredTime:5,message:2000};
  for(const [key,max] of Object.entries(limits))if(body[key]!==undefined&&(typeof body[key]!=="string"||body[key].length>max))throw new RequestError("Ungültiges Feld: "+key);
  if(!/^[+0-9 ()/-]{6,40}$/.test(body.phone||"") || (body.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)))throw new RequestError("Ungültige Kontaktdaten.");
  if(!serviceTypes.has(body.serviceType)||!/^\d{4}-\d{2}-\d{2}$/.test(body.preferredDate||"")||!/^([01]\d|2[0-3]):[0-5]\d$/.test(body.preferredTime||"")||!asPreferredDate(body.preferredDate,body.preferredTime))throw new RequestError("Ungültiger Termin oder Service.");
  if(!Number.isSafeInteger(Number(body.mileage||0))||Number(body.mileage||0)<0||Number(body.mileage||0)>2000000)throw new RequestError("Ungültiger Kilometerstand.");
  if(body.photos?.length)throw new RequestError("Fotos werden nicht über öffentliche Formulare angenommen.");

  const required = ["customerName", "phone", "vehicleBrand", "vehicleModel", "serviceType", "preferredDate", "preferredTime"];
  const missing = required.some((field) => !String(body[field] || "").trim());
  if (missing) {
    return NextResponse.json({ error: "Bitte alle Pflichtfelder ausfuellen." }, { status: 400 });
  }

  if (body.gdprConsent !== true) return NextResponse.json({ error: "Bitte bestätigen Sie den Datenschutz." }, { status: 400 });
  let db: any;
  try {
    db = getDb();
    const serviceType = serviceTypes.has(body.serviceType) ? body.serviceType : "Sonstiges";
    const bookingRequest = await db.portalRequest.create({
      data: {
        customerName: String(body.customerName || "").trim(),
        phone: String(body.phone || "").trim(),
        whatsapp: String(body.whatsapp || body.phone || "").trim(),
        email: String(body.email || "").trim(),
        preferredDate: asPreferredDate(body.preferredDate, body.preferredTime),
        preferredTime: String(body.preferredTime || "").trim(),
        serviceType,
        message: String(body.message || "").trim(),
        gdprConsent: Boolean(body.gdprConsent),
        vehicleBrand: String(body.vehicleBrand || "").trim(),
        vehicleModel: String(body.vehicleModel || "").trim(),
        licensePlate: String(body.licensePlate || "").trim(),
        mileage: Number(body.mileage || 0),
        photos: JSON.stringify([]),
        status: "ANGEFRAGT"
      }
    });

    return NextResponse.json({ id: bookingRequest.id });
  } catch {
    return NextResponse.json({ error: "Online-Anfragen sind momentan nicht verfügbar. Bitte kontaktieren Sie uns telefonisch oder per WhatsApp." }, { status: 503 });
  }
  }catch(e){return requestError(e);}
}
