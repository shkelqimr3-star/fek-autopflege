import { requestError, boundedJson, imageData, RequestError } from "@/lib/request-security";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_NAME, readSession } from "@/lib/auth";
import { validateHours, type WorkshopHours } from "@/lib/workshop-hours";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireAdmin() {
  const user = await readSession(cookies().get(COOKIE_NAME)?.value);
  if (!user) return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });
  if (user.role !== "ADMIN") return NextResponse.json({ error: "Nur Admins duerfen Einstellungen aendern." }, { status: 403 });
  return null;
}

export async function PUT(request: Request) {
  const blocked = await requireAdmin();
  if (blocked) return blocked;
  let body:any;try{body=await boundedJson(request,750000);}catch(e){return requestError(e);}
  const db = getDb();
  try {
    // Keep schedule edits separate from profile saves, including older clients.
    if ("workshopHours" in body) {
      let plan: WorkshopHours;
      try { plan = validateHours(body.workshopHours); }
      catch (error) {
        throw new RequestError(error instanceof Error ? error.message : "Ungültiger Wochenplan.");
      }
      const current = await db.companySettings.findFirst({select:{id:true, openingHours:true}});
      if (!current || (current.openingHours ?? "") !== body.previousHours) {
        throw new RequestError("Der Wochenplan hat sich geändert. Bitte neu laden und prüfen.", 409);
      }
      const openingHours = JSON.stringify(plan);
      const saved = await db.companySettings.updateMany({
        where:{id:current.id, openingHours:current.openingHours},
        data:{openingHours, weekendAvailability:plan.confirmed && !!(plan.days[5] || plan.days[6])}
      });
      if (saved.count !== 1) throw new RequestError("Bitte neu laden und den Wochenplan prüfen.", 409);
      return NextResponse.json({openingHours});
    }
    const existing = await db.companySettings.findFirst();
    const data = {
      companyName: body.companyName || "F.E.K Autopflege",
      logoDataUrl: body.logoDataUrl ? imageData(body.logoDataUrl) : existing?.logoDataUrl || "",
      address: body.address || "",
      phone: body.phone || "",
      email: body.email || "",
      website: body.website || "",
      taxNumber: body.taxNumber || "",
      vatRate: Number(body.vatRate || 19),
      invoicePrefix: existing?.invoicePrefix || (/^[A-Z0-9-]{1,12}$/.test(body.invoicePrefix||"RE")?body.invoicePrefix||"RE":"RE"),
      ...(!existing ? {openingHours:"", weekendAvailability:false} : {})
    };
    const settings = existing
      ? await db.companySettings.update({ where: { id: existing.id }, data })
      : await db.companySettings.create({ data });
    return NextResponse.json({ settings });
  } catch(e) { return requestError(e); }
}
