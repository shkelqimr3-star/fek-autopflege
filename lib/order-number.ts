import type { Prisma } from "@prisma/client";
import { RequestError } from "@/lib/request-security";

// Called inside the same transaction as workOrder.create. PostgreSQL's row
// update serializes increments; a failed creation rolls the increment back.
export async function allocateOrderNumber(tx: Prisma.TransactionClient): Promise<string> {
  const settings = await tx.companySettings.findFirst({ select: { id: true } });
  if (!settings) throw new RequestError("Bitte zuerst die Firmeneinstellungen vervollständigen.");
  const updated = await tx.companySettings.update({
    where: { id: settings.id },
    data: { nextOrderNumber: { increment: 1 } },
    select: { nextOrderNumber: true }
  });
  const sequence = updated.nextOrderNumber - 1;
  if (sequence < 1 || sequence > 999999) throw new RequestError("Auftragsnummernkreis erschöpft. Bitte Administrator kontaktieren.", 409);
  const year = new Intl.DateTimeFormat("en", { timeZone: "Europe/Berlin", year: "numeric" }).format(new Date());
  return `KA-${year}-${String(sequence).padStart(6, "0")}`;
}
