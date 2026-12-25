import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { clientKey, rateLimit, requestError } from "@/lib/request-security";
import { availabilityDay, suggestedSlots } from "@/lib/availability";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request) {
  const date=new URL(request.url).searchParams.get("date")??"", now=new Date();
  const day=availabilityDay(date,now);
  if(!day) return NextResponse.json({error:"Bitte ein Datum innerhalb der nächsten 60 Tage auswählen."},{status:400});
  try {
    await rateLimit("availability:"+clientKey(request),60,900);
    const db=getDb();
    const [appointments,pending,settings]=await Promise.all([
      db.appointment.findMany({where:{startsAt:{lt:day.end},endsAt:{gt:day.start},status:{notIn:["STORNIERT","ABGELEHNT","ABGESCHLOSSEN"]}},select:{startsAt:true,endsAt:true}}),
      db.portalRequest.findMany({where:{status:"ANGEFRAGT",preferredDate:{gte:new Date(day.start.getTime()-86400000),lt:new Date(day.end.getTime()+86400000)}},select:{preferredDate:true,preferredTime:true}}),
      db.companySettings.findFirst({select:{weekendAvailability:true}})
    ]);
    return NextResponse.json({slots:suggestedSlots(date,now,appointments,pending,settings?.weekendAvailability??false)},{headers:{"Cache-Control":"no-store"}});
  }catch(e){return requestError(e);}
}
