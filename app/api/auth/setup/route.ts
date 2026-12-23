import { requestError, boundedJson, rateLimit, clientKey, imageData } from "@/lib/request-security";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { hashPassword, sessionCookie, signSession, safeEqual } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body:any;try{await rateLimit("setup:"+clientKey(request),5,900);body=await boundedJson(request,750000);}catch(e){return requestError(e);}
  if (!process.env.FEK_SETUP_CODE || typeof body.setupCode!=="string" || !safeEqual(body.setupCode,process.env.FEK_SETUP_CODE)) {
    return NextResponse.json({ error: "Einrichtungscode ist ungültig." }, { status: 403 });
  }
  if (!process.env.FEK_AUTH_SECRET || process.env.FEK_AUTH_SECRET.length < 32) return NextResponse.json({ error: "Server noch nicht vollständig eingerichtet." }, { status: 503 });
  if (typeof body.email!=="string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) || body.email.length>254 || typeof body.password !== "string" || body.password.length < 8 || Buffer.byteLength(body.password)>256) return NextResponse.json({ error: "Bitte E-Mail und ein Passwort mit mindestens 8 Zeichen angeben." }, { status: 400 });
  const db = getDb();
  try {
    const user = await db.$transaction(async(tx:any)=>{
    const users = await tx.staffUser.count();
    if (users > 0) {
      throw new Error("Setup already completed");
    }
    const created = await tx.staffUser.create({
      data: {
        name: body.name || "F.E.K Autopflege Admin",
        email: String(body.email || "").toLowerCase(),
        passwordHash: await hashPassword(String(body.password || "")),
        role: "ADMIN"
      }
    });
    await tx.companySettings.create({
      data: {
        companyName: body.companyName || "F.E.K Autopflege",
        logoDataUrl: imageData(body.logoDataUrl),
        address: body.address || "Birkenstraße 5, 71573 Allmersbach im Tal",
        phone: body.phone || "0151 68809303",
        email: body.companyEmail || "f.e.k-autopflege@outlook.de",
        website: body.website || "",
        taxNumber: body.taxNumber || "",
        vatRate: Number(body.vatRate || 19),
        invoicePrefix: /^[A-Z0-9-]{1,12}$/.test(body.invoicePrefix||"RE")?body.invoicePrefix||"RE":"RE",
        openingHours: body.openingHours || "",
        weekendAvailability: body.weekendAvailability === "on" || body.weekendAvailability === true
      }
    });
    return created;
    },{isolationLevel:"Serializable"});
    const sessionUser = { id: user.id, email: user.email, name: user.name, role: user.role };
    return NextResponse.json(
      { user: sessionUser },
      { headers: { "Set-Cookie": sessionCookie(await signSession(sessionUser)) } }
    );
  } catch(e) { return requestError(e); }
}
