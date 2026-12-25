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
export function suggestedSlots(date: string, now: Date, intervals: Interval[], pending: RequestTime[], weekends: boolean) {
  if (!availabilityDay(date, now)) return [];
  const weekday = new Date(date+"T00:00:00Z").getUTCDay();
  if (!weekends && (weekday===0 || weekday===6)) return [];
  const duration = SLOT_MINUTES*60000;
  const occupied = [...intervals, ...pending.flatMap(r=>{
    const startsAt = storedBookingDate(r.preferredDate,r.preferredTime);
    return startsAt ? [{startsAt,endsAt:new Date(startsAt.getTime()+duration)}] : [];
  })];
  return Array.from({length:8},(_,i)=>String(i+9).padStart(2,"0")+":00").filter(time=>{
    const startsAt=berlinBookingDate(date,time);
    if (!startsAt || startsAt <= now) return false;
    const endsAt = startsAt.getTime()+duration;
    return !occupied.some(b=>startsAt.getTime()<b.endsAt.getTime() && endsAt>b.startsAt.getTime());
  });
}
export function reminderWindow(now:Date) {
  return {today:berlinBookingDate(calendarDate(now),"00:00")!, end:berlinBookingDate(calendarDate(now,31),"00:00")!};
}
export function reminderTiming(dueAt:Date|string,now:Date) {
  const value = new Date(dueAt).getTime(), {today,end}=reminderWindow(now);
  return value<today.getTime()?"overdue":value<end.getTime()?"upcoming":"later";
}
