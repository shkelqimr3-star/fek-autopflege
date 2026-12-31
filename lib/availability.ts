import { workdayFor, type WorkshopHours } from "./workshop-hours";
import { berlinBookingDate, berlinDayBounds, storedBookingDate } from "./booking-time";

export const SLOT_MINUTES = 60;
export function calendarDate(now: Date, offset = 0) {
  const local = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year:"numeric", month:"2-digit", day:"2-digit" }).format(now);
  const day = new Date(local + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0,10);
}
export function availabilityDay(date: string, now: Date) {
  const start = berlinBookingDate(date, "00:00");
  if (!start || date < calendarDate(now) || date > calendarDate(now,60)) return null;
  return berlinDayBounds(start);
}
type Interval = { startsAt: Date; endsAt: Date };
type RequestTime = { preferredDate: Date | null; preferredTime: string | null };
function minutes(time: string) {
  return Number(time.slice(0,2)) * 60 + Number(time.slice(3));
}
function clock(m: number) {
  return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
}

export function suggestedSlots(date: string, now: Date, intervals: Interval[], pending: RequestTime[], plan: WorkshopHours | null) {
  const shift = workdayFor(date, plan);
  if (!shift || !availabilityDay(date, now)) return [];
  const duration = SLOT_MINUTES * 60_000;
  const occupied = [...intervals, ...pending.flatMap(r => {
    const startsAt = storedBookingDate(r.preferredDate, r.preferredTime);
    return startsAt ? [{startsAt, endsAt: new Date(startsAt.getTime() + duration)}] : [];
  })];
  const slots: string[] = [];
  let start = minutes(shift.from);
  // Start a fresh hourly grid after each break, including half-hour openings.
  for (const pause of [...shift.breaks, {from: shift.to, to: shift.to}]) {
    const stop = minutes(pause.from);
    for (let m = start; m + SLOT_MINUTES <= stop; m += SLOT_MINUTES) {
      const time = clock(m);
      const from = berlinBookingDate(date, time);
      const to = berlinBookingDate(date, clock(m + SLOT_MINUTES));
      // Skip missing or ambiguous Berlin times and slots across a DST change.
      if (!from || !to || from <= now || to.getTime() - from.getTime() !== duration) continue;
      if (!occupied.some(item => from < item.endsAt && to > item.startsAt)) slots.push(time);
    }
    start = minutes(pause.to);
  }
  return slots;
}
export function reminderWindow(now:Date) {
  return {today:berlinBookingDate(calendarDate(now),"00:00")!, end:berlinBookingDate(calendarDate(now,31),"00:00")!};
}
export function reminderTiming(dueAt:Date|string,now:Date) {
  const value = new Date(dueAt).getTime(), {today,end}=reminderWindow(now);
  return value<today.getTime()?"overdue":value<end.getTime()?"upcoming":"later";
}
