import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE_NAME,clearSessionCookie,revokeSession } from "@/lib/auth";
import { requestError } from "@/lib/request-security";
export const runtime="nodejs";
export async function POST(){try{await revokeSession(cookies().get(COOKIE_NAME)?.value);return NextResponse.json({ok:true},{headers:{"Set-Cookie":clearSessionCookie()}});}catch(e){return requestError(e);}}
