import { QUOTE_PENDING } from "./online-request";
type RequestStatus={id:string;status:string};
export function pendingRequestIds(requests: readonly RequestStatus[]) {
  return new Set(requests.filter(r=>r.status==="ANGEFRAGT"||r.status===QUOTE_PENDING).map(r=>r.id));
}
export function newlyPending(previous:ReadonlySet<string>,next:ReadonlySet<string>) {
  return Array.from(next).filter(id=>!previous.has(id));
}
