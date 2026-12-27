import test from "node:test";
import assert from "node:assert/strict";
import { summarizeOrders,summarizeAppointments } from "../lib/dashboard-metrics";
import { berlinMonthBounds } from "../lib/booking-time";
test("Dashboard counts unique on-site vehicles, not planned or collected orders",()=>{
 const orders=[
  {id:"1",status:"IN_ARBEIT",vehicle:{id:"a"}},
  {id:"2",status:"WARTET_AUF_TEILE",vehicle:{id:"a"}},
  {id:"3",status:"BEZAHLT",vehicle:{id:"b"}},
  {id:"4",status:"GEPLANT",vehicle:{id:"c"}},
  {id:"5",status:"ABGEHOLT",vehicle:{id:"d"}}
 ];
 const summary=summarizeOrders(orders);
 assert.equal(summary.open,3);assert.equal(summary.working,1);assert.equal(summary.waiting,1);assert.equal(summary.ready,1);
 assert.deepEqual(summary.vehicles.map(v=>v.id),["a","b"]);
 const changed=summarizeOrders(orders,{"1":"ABGEHOLT","2":"ABGEHOLT"});
 assert.equal(changed.open,1);assert.deepEqual(changed.vehicles.map(v=>v.id),["b"]);
});
test("cancelled appointments are excluded, completed appointments are not pending",()=>{
 const rows=["STORNIERT","ABGESCHLOSSEN","BESTAETIGT","ANGEFRAGT"].map((status,i)=>({status,startsAt:new Date(2026,11,26,10-i)}));
 const summary=summarizeAppointments(rows);
 assert.equal(summary.total,3);assert.equal(summary.completed,1);assert.equal(summary.confirmed,1);
 assert.deepEqual(summary.pending.map(a=>a.status),["ANGEFRAGT","BESTAETIGT"]);
 assert.equal(summarizeAppointments([]).total,0);
});
test("Berlin invoice month changes at German midnight and covers DST transitions",()=>{
 const winter=berlinMonthBounds(new Date("2026-12-31T23:15:00Z"));
 assert.equal(winter.start.toISOString(),"2026-12-31T23:00:00.000Z");
 assert.equal(winter.end.toISOString(),"2027-01-31T23:00:00.000Z");
 const spring=berlinMonthBounds(new Date("2026-03-15T12:00:00Z"));
 assert.equal(spring.start.toISOString(),"2026-02-28T23:00:00.000Z");
 assert.equal(spring.end.toISOString(),"2026-03-31T22:00:00.000Z");
});
