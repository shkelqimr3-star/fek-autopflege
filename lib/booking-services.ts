/** Shared catalog for homepage, public booking and server-side validation.
 * These are request categories; availability is confirmed by the workshop.
 */
export const workshopServiceGroups = [
  { title: "Wartung & Inspektion", services: ["Ölwechsel", "Inspektion", "Filterwechsel", "Zündkerzen", "TÜV-Vorbereitung"] },
  { title: "Bremsen, Räder & Fahrwerk", services: ["Bremsen", "Reifenwechsel", "Radlager", "Stoßdämpfer", "Fahrwerk & Lenkung"] },
  { title: "Motor & Antrieb", services: ["Zahnriemenwechsel", "Steuerkettenwechsel", "Wasserpumpe", "Kupplung", "Auspuff"] },
  { title: "Elektrik & Klimaanlage", services: ["Fehlerdiagnose", "Batterie", "Klimaservice", "Beleuchtung"] },
] as const;

export const workshopServices = workshopServiceGroups.flatMap(group => [...group.services]);
const workshopSet = new Set<string>(["KFZ-Service", ...workshopServices]);
const legacyAliases: Readonly<Record<string, string>> = {
  "Ölservice": "Ölwechsel",
  "Diagnose": "Fehlerdiagnose",
  "Klimaanlage": "Klimaservice",
  "TÜV Vorbereitung": "TÜV-Vorbereitung",
};
const allowed = new Set<string>(["Fahrzeugpolitur", "Keramikversiegelung", "Sonstiges", ...Array.from(workshopSet), ...Object.keys(legacyAliases)]);

export function isBookingService(value: unknown): value is string {
  return typeof value === "string" && allowed.has(value);
}
export function normalizeBookingService(value: unknown): string {
  if (!isBookingService(value)) return "";
  return Object.hasOwn(legacyAliases, value) ? legacyAliases[value] : value;
}
export function isWorkshopService(value: unknown): boolean {
  return workshopSet.has(normalizeBookingService(value));
}
export function bookingServiceHref(service: string): string {
  return "/booking?service=" + encodeURIComponent(service);
}

export const MAX_BOOKING_SERVICES = 8;
export function bookingServiceSelection(values: unknown): string[] | null {
  if (!Array.isArray(values) || !values.length || values.length > MAX_BOOKING_SERVICES) return null;
  const normalized = values.map(normalizeBookingService);
  if (normalized.some(value => !value) || new Set(normalized).size !== normalized.length) return null;
  return normalized;
}
export function bookingServiceLabel(values: string[]): string {
  return values.join(" · ");
}
