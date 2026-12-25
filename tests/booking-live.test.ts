import test from "node:test";
import assert from "node:assert/strict";
import { pendingRequestIds, newlyPending } from "../lib/booking-live";
test("recognizes new appointments and quote requests, not completed records",()=>{
  const existing=pendingRequestIds([{id:"a",status:"ANGEFRAGT"},{id:"old",status:"BESTAETIGT"}]);
  const next=pendingRequestIds([{id:"a",status:"ANGEFRAGT"},{id:"b",status:"ANGEBOT_ANGEFRAGT"},{id:"c",status:"ANGEFRAGT"},{id:"done",status:"ANGEBOT_BEARBEITET"}]);
  assert.deepEqual(newlyPending(existing,next),["b","c"]);
});
test("no duplicate alert on repeated snapshot or status change of known request",()=>{
  assert.deepEqual(newlyPending(new Set(["a","b"]),new Set(["b"])),[]);
  assert.deepEqual(newlyPending(new Set(["a"]),new Set(["a"])),[]);
});
test("detects new request even when count remains equal",()=>{
  assert.deepEqual(newlyPending(new Set(["a","b"]),new Set(["a","c"])),["c"]);
});
