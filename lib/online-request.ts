export const QUOTE_HREF="/booking?anfrage=angebot";
export const QUOTE_PENDING="ANGEBOT_ANGEFRAGT";
export const QUOTE_DONE="ANGEBOT_BEARBEITET";
export const QUOTE_REJECTED="ANGEBOT_ABGELEHNT";
export function isQuoteStatus(status:string){return [QUOTE_PENDING,QUOTE_DONE,QUOTE_REJECTED].includes(status);}
export type OnlineRequestAction="confirm"|"reject"|"convert"|"quote-done"|"quote-reject";
