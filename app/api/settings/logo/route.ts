import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE_NAME,readSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
export const dynamic="force-dynamic";
export async function GET(){const u=await readSession(cookies().get(COOKIE_NAME)?.value);if(!u||u.role!=="ADMIN")return NextResponse.json({error:"Keine Berechtigung."},{status:403});const s=await getDb().companySettings.findFirst({select:{logoDataUrl:true}});return NextResponse.json({logoDataUrl:s?.logoDataUrl||""});}
