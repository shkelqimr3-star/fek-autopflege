import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE_NAME,readSession } from "@/lib/auth";
import { loadAppData } from "@/lib/repository";
import { requestError } from "@/lib/request-security";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(){try{
 const user=await readSession(cookies().get(COOKIE_NAME)?.value);
 if(!user)return NextResponse.json({error:"Nicht angemeldet."},{status:401});
 return NextResponse.json(await loadAppData(user.role),{headers:{"Cache-Control":"private, no-store"}});
}catch(e){return requestError(e);}}
