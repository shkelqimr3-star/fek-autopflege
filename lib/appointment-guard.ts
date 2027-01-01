import type { Prisma } from "@prisma/client";
import { berlinBookingDate, berlinParts } from "./booking-time";
import { readHours, workdayFor } from "./workshop-hours";
import { RequestError } from "./request-security";

const inactive = ["STORNIERT", "ABGELEHNT", "ABGESCHLOSSEN"];

// All paths that can reserve an interval run this read and their write in
// one Serializable transaction. A concurrent conflicting writer must retry.
export async function checkAppointment(
  tx: Prisma.TransactionClient, start: Date, end: Date, status: string, exceptId?: string
) {
  if (!(start < end)) throw new RequestError("Ungültiger Terminzeitraum.");
  if (inactive.includes(status)) return;
  await checkOpeningHours(tx, start, end);
  const conflict = await tx.appointment.findFirst({
    where:{
      ...(exceptId ? {id:{not:exceptId}} : {}),
      status:{notIn:inactive}, startsAt:{lt:end}, endsAt:{gt:start}
    },
    select:{id:true}
  });
  if (conflict) throw new RequestError("Dieser Zeitraum ist bereits belegt. Bitte einen anderen Termin wählen.", 409);
}

// Public requests must respect the same weekly plan without exposing the calendar.
export async function checkOpeningHours(tx: Pick<Prisma.TransactionClient,"companySettings">, start: Date, end: Date) {
  const settings = await tx.companySettings.findFirst({select:{openingHours:true}});
  const plan = readHours(settings?.openingHours);
  // When the workshop hasn't approved hours, keep manual scheduling available.
  if (plan?.confirmed) {
    const {date} = berlinParts(start);
    const day = workdayFor(date, plan);
    if (!day) throw new RequestError("Die Werkstatt ist an diesem Tag geschlossen.", 409);
    const opens = berlinBookingDate(date,day.from);
    const closes = berlinBookingDate(date,day.to);
    if (!opens || !closes || start < opens || end > closes) {
      throw new RequestError("Der Termin liegt außerhalb der bestätigten Öffnungszeiten.", 409);
    }
    for (const pause of day.breaks) {
      const from = berlinBookingDate(date,pause.from);
      const to = berlinBookingDate(date,pause.to);
      if (!from || !to || (start < to && end > from)) {
        throw new RequestError("Der Termin überschneidet sich mit einer Pause.", 409);
      }
    }
  }
}
