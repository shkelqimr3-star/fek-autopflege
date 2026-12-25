import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_NAME, readSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { QUOTE_PENDING } from "@/lib/online-request";
import { reminderWindow } from "@/lib/availability";
import { requestError } from "@/lib/request-security";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET() {
  const user=await readSession(cookies().get(COOKIE_NAME)?.value);
  if(!user)return NextResponse.json({error:"Nicht angemeldet."},{status:401});
  if(user.role!=="ADMIN")return NextResponse.json({error:"Keine Berechtigung."},{status:403});
  try {
    const db=getDb(), {today,end}=reminderWindow(new Date());
    const [appointments,quotes,latest,overdue,upcoming]=await Promise.all([
      db.portalRequest.count({where:{status:"ANGEFRAGT"}}),
      db.portalRequest.count({where:{status:QUOTE_PENDING}}),
      db.portalRequest.findFirst({where:{status:{in:["ANGEFRAGT",QUOTE_PENDING]}},orderBy:[{createdAt:"desc"},{id:"desc"}],select:{id:true,createdAt:true}}),
      db.reminder.count({where:{done:false,dueAt:{lt:today}}}),
      db.reminder.count({where:{done:false,dueAt:{gte:today,lt:end}}})
    ]);
    return NextResponse.json({appointments,quotes,latestId:latest?.id??null,latestAt:latest?.createdAt.toISOString()??null,overdue,upcoming},{headers:{"Cache-Control":"private, no-store"}});
  }catch(e){return requestError(e);}
}
