const berlinFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});

export function berlinParts(value: Date): { date: string; time: string } {
  const parts = Object.fromEntries(berlinFormatter.formatToParts(value).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

// Booking dates are future local German dates (CET/CEST). Reject invalid
// dates and nonexistent/ambiguous local times instead of silently shifting.
export function berlinBookingDate(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const wall = new Date(`${date}T${time}:00Z`);
  if (!Number.isFinite(wall.getTime()) || wall.toISOString().slice(0, 16) !== `${date}T${time}`) return null;
  const candidates = [1, 2].map(offset => new Date(wall.getTime() - offset * 3600000))
    .filter(candidate => { const p = berlinParts(candidate); return p.date === date && p.time === time; });
  return candidates.length === 1 ? candidates[0] : null;
}

// New requests store the actual UTC instant. Older requests stored their
// local wall time as UTC on Vercel; preferredTime preserves that intent.
export function storedBookingDate(value: Date | string | null, time: string | null): Date | null {
  if (!value || !time) return null;
  const stored = new Date(value);
  if (!Number.isFinite(stored.getTime())) return null;
  const local = berlinParts(stored);
  if (local.time === time) return berlinBookingDate(local.date, time);
  return berlinBookingDate(stored.toISOString().slice(0, 10), time);
}

// Admin's datetime-local form expresses a Berlin wall time; existing ISO
// instants (with Z or numeric offset) must not be shifted a second time.
export function appointmentInputDate(value: string): Date | null {
  const local = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(value);
  if (local) return berlinBookingDate(local[1], local[2]);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

export function berlinDayBounds(now: Date) {
  const { date } = berlinParts(now);
  const next = new Date(date+"T00:00:00Z");
  next.setUTCDate(next.getUTCDate()+1);
  return { start: berlinBookingDate(date,"00:00")!, end: berlinBookingDate(next.toISOString().slice(0,10),"00:00")! };
}

/** Start-inclusive/end-exclusive calendar month in the workshop's time zone. */
export function berlinMonthBounds(now: Date) {
  const {date}=berlinParts(now);
  const first=date.slice(0,7)+"-01";
  const next=new Date(first+"T00:00:00Z");
  next.setUTCMonth(next.getUTCMonth()+1);
  return {start:berlinBookingDate(first,"00:00")!,end:berlinBookingDate(next.toISOString().slice(0,10),"00:00")!};
}
