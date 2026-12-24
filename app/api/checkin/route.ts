import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE_NAME, readSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { boundedJson, RequestError, requestError } from "@/lib/request-security";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const checkinStatuses = ["GEPLANT", "ANGENOMMEN", "DIAGNOSE_LAEUFT", "WARTET_AUF_TEILE", "IN_ARBEIT"];
async function authenticated() {
  const user = await readSession(cookies().get(COOKIE_NAME)?.value);
  if (!user) throw new RequestError("Nicht angemeldet.", 401);
  return user;
}
export async function GET() {
  try {
    await authenticated();
    // Reception only receives the operational fields necessary for check-in.
    const orders = await getDb().workOrder.findMany({
      where: { status: { in: checkinStatuses }, invoice: { is: null } },
      select: { id: true, number: true, vehicleId: true, status: true },
      orderBy: { createdAt: "desc" }
    });
    return NextResponse.json({ orders }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return requestError(error); }
}
export async function POST(request: Request) {
  try {
    await authenticated();
    const { orderId } = await boundedJson(request, 4096);
    if (typeof orderId !== "string" || !orderId.trim() || orderId.length > 128) throw new RequestError("Ungültiger Auftrag.");
    const db = getDb();
    // Only the planned -> accepted transition is permitted here.
    const changed = await db.workOrder.updateMany({
      where: { id: orderId, status: "GEPLANT", invoice: { is: null } },
      data: { status: "ANGENOMMEN" }
    });
    if (changed.count === 1) return NextResponse.json({ ok: true });
    const current = await db.workOrder.findUnique({ where: { id: orderId }, select: { status: true, invoice: { select: { id: true } } } });
    if (!current) throw new RequestError("Auftrag nicht gefunden.", 404);
    if (!current.invoice && current.status === "ANGENOMMEN") return NextResponse.json({ ok: true });
    throw new RequestError("Dieser Auftrag kann nicht eingecheckt werden. Bitte aktualisieren.", 409);
  } catch (error) { return requestError(error); }
}
