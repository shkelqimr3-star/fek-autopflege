import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { hashPassword, sessionCookie, signSession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json();
  if (!process.env.FEK_SETUP_CODE || body.setupCode !== process.env.FEK_SETUP_CODE) {
    return NextResponse.json({ error: "Einrichtungscode ist ungültig." }, { status: 403 });
  }
  if (!process.env.FEK_AUTH_SECRET || process.env.FEK_AUTH_SECRET.length < 32) return NextResponse.json({ error: "Server noch nicht vollständig eingerichtet." }, { status: 503 });
  if (!body.email || typeof body.password !== "string" || body.password.length < 8) return NextResponse.json({ error: "Bitte E-Mail und ein Passwort mit mindestens 8 Zeichen angeben." }, { status: 400 });
  const db = getDb();
  try {
    const users = await db.staffUser.count();
    if (users > 0) {
      return NextResponse.json({ error: "Setup wurde bereits abgeschlossen." }, { status: 409 });
    }
    const user = await db.staffUser.create({
      data: {
        name: body.name || "F.E.K Autopflege Admin",
        email: String(body.email || "").toLowerCase(),
        passwordHash: hashPassword(String(body.password || "")),
        role: "ADMIN"
      }
    });
    await db.companySettings.create({
      data: {
        companyName: body.companyName || "F.E.K Autopflege",
        logoDataUrl: body.logoDataUrl || "",
        address: body.address || "Birkenstraße 5, 71573 Allmersbach im Tal",
        phone: body.phone || "0151 68809303",
        email: body.companyEmail || "f.e.k-autopflege@outlook.de",
        website: body.website || "",
        taxNumber: body.taxNumber || "",
        vatRate: Number(body.vatRate || 19),
        invoicePrefix: body.invoicePrefix || "RE",
        openingHours: body.openingHours || "",
        weekendAvailability: body.weekendAvailability === "on" || body.weekendAvailability === true
      }
    });
    const sessionUser = { id: user.id, email: user.email, name: user.name, role: user.role };
    return NextResponse.json(
      { user: sessionUser },
      { headers: { "Set-Cookie": sessionCookie(signSession(sessionUser)) } }
    );
  } finally {
    await db.$disconnect();
  }
}
