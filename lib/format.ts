export const currency = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR"
});

export const number = new Intl.NumberFormat("de-DE");

const dateFormatter = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit", month: "2-digit", year: "numeric"
});
const timeFormatter = new Intl.DateTimeFormat("de-DE", {
  hour: "2-digit", minute: "2-digit", timeZone:"Europe/Berlin"
});

export function formatDate(value: Date | string) {
  return dateFormatter.format(new Date(value));
}

const appointmentDay = new Intl.DateTimeFormat("de-DE", {
  day:"2-digit", month:"2-digit", year:"numeric", timeZone:"Europe/Berlin"
});
export function formatAppointmentDate(value:Date | string) {
  return appointmentDay.format(new Date(value));
}

export function formatTime(value: Date | string) {
  return timeFormatter.format(new Date(value));
}

export function whatsappLink(phone: string, message: string) {
  const normalized = phone.replace(/[^+\d]/g, "");
  const international=normalized.startsWith("+")?normalized.slice(1):normalized.startsWith("00")?normalized.slice(2):normalized.startsWith("0")?"49"+normalized.slice(1):normalized;
  return `https://wa.me/${international}?text=${encodeURIComponent(message)}`;
}

/** Internally generated IDs are not actual registration plates. */
export function displayPlate(value?: string | null) {
  return !value || value.startsWith("ANFRAGE-") || /^NEU-\d{13}$/.test(value) ? "Kennzeichen offen" : value;
}
