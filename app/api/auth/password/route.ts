import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE_NAME, clearSessionCookie, hashPassword, readSession, verifyPassword } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { boundedJson, rateLimit, RequestError, requestError } from "@/lib/request-security";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await readSession(cookies().get(COOKIE_NAME)?.value);
    if (!user) throw new RequestError("Nicht angemeldet.", 401);
    await rateLimit("password-change:" + user.id, 5, 900);
    const { currentPassword, newPassword } = await boundedJson(request, 4096);
    if (typeof currentPassword !== "string" || !currentPassword || Buffer.byteLength(currentPassword) > 256 ||
        typeof newPassword !== "string" || newPassword.length < 12 || Buffer.byteLength(newPassword) > 256)
      throw new RequestError("Bitte das aktuelle und ein neues Passwort mit mindestens 12 Zeichen eingeben.");
    if (currentPassword === newPassword) throw new RequestError("Das neue Passwort muss sich vom bisherigen unterscheiden.");
    const db = getDb();
    const existing = await db.staffUser.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
    if (!existing || !(await verifyPassword(currentPassword, existing.passwordHash)))
      throw new RequestError("Das aktuelle Passwort ist falsch.", 403);
    const passwordHash = await hashPassword(newPassword);
    await db.$transaction(async (tx: Prisma.TransactionClient) => {
      // Compare and set avoids overwriting a concurrent password change.
      const changed = await tx.staffUser.updateMany({ where: { id: user.id, passwordHash: existing.passwordHash }, data: { passwordHash } });
      if (changed.count !== 1) throw new RequestError("Das Passwort wurde zwischenzeitlich geändert. Bitte erneut anmelden.", 409);
      await tx.authSession.deleteMany({ where: { userId: user.id } });
    });
    return NextResponse.json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie(), "Cache-Control": "no-store" } });
  } catch (error) { return requestError(error); }
}
