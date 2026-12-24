// Server-side opt-in; absent or any value other than "true" is disabled.
export function invoicingEnabled(): boolean {
  return process.env.FEK_INVOICING_ENABLED === "true";
}
export const invoicingDisabledMessage = "Rechnungen sind derzeit deaktiviert. Angebote und Werkstattaufträge bleiben verfügbar.";
