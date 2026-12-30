import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE_NAME,readSession } from "@/lib/auth";
import { loadAppData, loadWorkshopRows } from "@/lib/repository";
import { requestError } from "@/lib/request-security";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request: Request){try{
 const user=await readSession(cookies().get(COOKIE_NAME)?.value);
 if(!user)return NextResponse.json({error:"Nicht angemeldet."},{status:401});
 const compact = request?.headers.get("X-Workshop-Format") === "rows-v1";
 return NextResponse.json(compact ? await loadWorkshopRows(user.role) : await loadAppData(user.role),{headers:{"Cache-Control":"private, no-store"}});
}catch(e){return requestError(e);}}
