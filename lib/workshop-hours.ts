// Monday is index 0. Times are local to the workshop in Europe/Berlin.
export const dayNames = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
export type Period = { from: string; to: string };
export type Workday = Period & { breaks: Period[] };
export type WorkshopHours = {
  version: 1;
  confirmed: boolean;
  days: (Workday | null)[];
  closedDates: string[];
};

export function emptyHours(): WorkshopHours {
  return {version: 1, confirmed: false, days: dayNames.map(() => null), closedDates: []};
}

const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function period(value: unknown, label: string): Period {
  if (!object(value) || typeof value.from !== "string" || typeof value.to !== "string" ||
      !clock.test(value.from) || !clock.test(value.to) || value.from >= value.to) {
    throw new Error(label + " – bitte eine gültige Anfangs- und eine spätere Endzeit eintragen.");
  }
  return {from: value.from, to: value.to};
}
export function validDate(date: unknown): date is string {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const d = new Date(date + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === date;
}

// Only explicit, complete plans can activate suggestions. Legacy free text never
// implies times, even when the previous weekend checkbox was selected.
export function validateHours(value: unknown): WorkshopHours {
  if (!object(value) || value.version !== 1 || typeof value.confirmed !== "boolean" ||
      !Array.isArray(value.days) || value.days.length !== 7 || !Array.isArray(value.closedDates) ||
      value.closedDates.length > 366 || !value.closedDates.every(validDate)) {
    throw new Error("Bitte Wochenplan und Schließtage prüfen.");
  }
  const days = value.days.map((row: unknown, i: number) => {
    if (row === null) return null;
    const label = dayNames[i];
    const shift = period(row, label);
    if (!object(row) || !Array.isArray(row.breaks) || row.breaks.length > 12) {
      throw new Error(label + " – bitte die Pausen prüfen.");
    }
    const breaks = row.breaks.map((b: unknown) => period(b, label + " · Pause"))
      .sort((a: Period, b: Period) => a.from.localeCompare(b.from));
    let end = shift.from;
    for (const b of breaks) {
      if (b.from < end || b.to > shift.to) {
        throw new Error(label + " – Pausen müssen innerhalb der Arbeitszeit liegen und dürfen sich nicht überschneiden.");
      }
      end = b.to;
    }
    return {...shift, breaks};
  });
  return {version: 1, confirmed: value.confirmed, days, closedDates: Array.from(new Set<string>(value.closedDates)).sort()};
}

export function readHours(raw?: string | null): WorkshopHours | null {
  if (!raw) return null;
  try { return validateHours(JSON.parse(raw)); } catch { return null; }
}

export function workdayFor(date: string, plan: WorkshopHours | null): Workday | null {
  if (!plan?.confirmed || !validDate(date) || plan.closedDates.includes(date)) return null;
  const weekday = (new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7;
  return plan.days[weekday];
}
