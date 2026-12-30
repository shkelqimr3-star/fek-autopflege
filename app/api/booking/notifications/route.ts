import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_NAME, readSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { storedBookingDate } from "@/lib/booking-time";
import { QUOTE_PENDING, QUOTE_DONE, QUOTE_REJECTED } from "@/lib/online-request";
import { planTiming } from "@/lib/maintenance-plan";
import { berlinToday } from "@/lib/vehicle-service-history";
import { reminderWindow } from "@/lib/availability";
import type { BookingRequest } from "@/lib/workshop-types";
type RawRequest = Omit<BookingRequest,"preferredDate"|"preferredTime"|"createdAt"> & {preferredDate:Date|null;preferredTime:string|null;createdAt:Date};
import { requestError } from "@/lib/request-security";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET() {
  try {
  const user=await readSession(cookies().get(COOKIE_NAME)?.value);
  if(!user)return NextResponse.json({error:"Nicht angemeldet."},{status:401});
  if(user.role!=="ADMIN")return NextResponse.json({error:"Keine Berechtigung."},{status:403});
    const db=getDb(), {today,end}=reminderWindow(new Date());
    // Same minimal fields as /api/data; no photos or unrelated workshop records.
    const select={id:true,customerName:true,phone:true,whatsapp:true,email:true,preferredDate:true,preferredTime:true,serviceType:true,message:true,gdprConsent:true,vehicleBrand:true,vehicleModel:true,licensePlate:true,mileage:true,status:true,createdAt:true} as const;
    const orderBy=[{createdAt:"desc" as const},{id:"desc" as const}];
    const [pending,recent,quoteHistory,overdue,upcoming,plans]=await Promise.all([
      db.portalRequest.findMany({where:{status:{in:["ANGEFRAGT",QUOTE_PENDING]}},select,orderBy}),
      db.portalRequest.findMany({where:{status:{in:["ABGELEHNT","BESTAETIGT","KONVERTIERT"]}},select,orderBy,take:3}),
      db.portalRequest.findMany({where:{status:{in:[QUOTE_DONE,QUOTE_REJECTED]}},select,orderBy,take:3}),
      db.reminder.count({where:{done:false,dueAt:{lt:today}}}),
      db.reminder.count({where:{done:false,dueAt:{gte:today,lt:end}}}),
      db.maintenancePlan.findMany({where:{active:true},select:{active:true,dueDate:true,dueMileage:true,vehicle:{select:{mileage:true}}}})
    ]);
    const requests=[...pending,...recent,...quoteHistory].map((r:RawRequest)=>({...r,preferredDate:storedBookingDate(r.preferredDate,r.preferredTime)?.toISOString()??null}));
    const maintenance = {overdue:0, upcoming:0};
    const date = berlinToday();
    for (const plan of plans) {
      const status = planTiming(plan, plan.vehicle.mileage, date);
      if (status === "overdue") maintenance.overdue++;
      if (status === "due" || status === "upcoming") maintenance.upcoming++;
    }
    return NextResponse.json({appointments:pending.filter((r:RawRequest)=>r.status==="ANGEFRAGT").length,quotes:pending.filter((r:RawRequest)=>r.status===QUOTE_PENDING).length,requests,overdue:overdue+maintenance.overdue,upcoming:upcoming+maintenance.upcoming},{headers:{"Cache-Control":"private, no-store"}});
  }catch(e){return requestError(e);}
}
