import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { clientKey, rateLimit, requestError } from "@/lib/request-security";
import { availabilityDay, suggestedSlots } from "@/lib/availability";
import { readHours, workdayFor } from "@/lib/workshop-hours";
import type { Prisma } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const date = new URL(request.url).searchParams.get("date") ?? "";
  const day = availabilityDay(date, new Date());
  if (!day) return NextResponse.json({error:"Bitte ein Datum innerhalb der nächsten 60 Tage auswählen."}, {status:400});
  try {
    await rateLimit("availability:" + clientKey(request), 60, 900);
    // A confirmation moves a request to an appointment. Read a single snapshot
    // so it cannot disappear between the two queries.
    const result = await getDb().$transaction(async (tx: Prisma.TransactionClient) => {
      const settings = await tx.companySettings.findFirst({select:{openingHours:true}});
      const plan = readHours(settings?.openingHours);
      if (!plan?.confirmed) return {state:"unconfirmed", slots:[]};
      if (!workdayFor(date, plan)) return {state:"closed", slots:[]};
      const appointments = await tx.appointment.findMany({
        where:{startsAt:{lt:day.end}, endsAt:{gt:day.start}, status:{notIn:["STORNIERT","ABGELEHNT","ABGESCHLOSSEN"]}},
        select:{startsAt:true, endsAt:true}
      });
      const pending = await tx.portalRequest.findMany({
        where:{status:"ANGEFRAGT", preferredDate:{gte:new Date(day.start.getTime()-86400000), lt:new Date(day.end.getTime()+86400000)}},
        select:{preferredDate:true, preferredTime:true}
      });
      return {state:"open", slots:suggestedSlots(date, new Date(), appointments, pending, plan)};
    }, {isolationLevel:"RepeatableRead"});
    return NextResponse.json(result, {headers:{"Cache-Control":"no-store"}});
  } catch(e) { return requestError(e); }
}
