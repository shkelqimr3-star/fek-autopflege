import { cookies } from "next/headers";
import { COOKIE_NAME, readSession } from "@/lib/auth";
import { NextResponse } from "next/server";
import { renderInvoicePdf } from "@/lib/invoice-pdf";
import { findInvoice, getCompanySettings } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const user=await readSession(cookies().get(COOKIE_NAME)?.value);
  if(!user)return NextResponse.json({error:"Nicht angemeldet."},{status:401});
  if(!["ADMIN","RECEPTION"].includes(user.role))return NextResponse.json({error:"Keine Berechtigung."},{status:403});
  const invoice = await findInvoice(params.id);

  if (!invoice) {
    return NextResponse.json({ error: "Beleg nicht gefunden" }, { status: 404 });
  }

  const settings = invoice.snapshot?.company ?? await getCompanySettings();
  const recipient=invoice.snapshot?.customer ?? invoice.customer;
  const pdf = await renderInvoicePdf(invoice,recipient,settings,invoice.snapshot?.document);
  const filename=String(invoice.number).replace(/[^a-zA-Z0-9._-]/g,"_");
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}.pdf"`,
      "Cache-Control":"private, no-store"
    }
  });
}
