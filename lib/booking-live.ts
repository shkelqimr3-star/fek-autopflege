import type { BookingRequest } from "./workshop-types";
import { QUOTE_PENDING } from "./online-request";
type RequestStatus={id:string;status:string};
export function pendingRequestIds(requests: readonly RequestStatus[]) {
  return new Set(requests.filter(r=>r.status==="ANGEFRAGT"||r.status===QUOTE_PENDING).map(r=>r.id));
}
export function newlyPending(previous:ReadonlySet<string>,next:ReadonlySet<string>) {
  return Array.from(next).filter(id=>!previous.has(id));
}

// The notification API returns flat rows. Compare all fields, including edits that
// keep the same ID and status, without depending on JSON key order.
export function sameRequests(a: readonly BookingRequest[], b: readonly BookingRequest[]) {
  return a.length === b.length && a.every((row, i) => {
    const keys = Object.keys(row) as (keyof BookingRequest)[];
    return keys.length === Object.keys(b[i]).length && keys.every(key => row[key] === b[i][key]);
  });
}
