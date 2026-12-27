import {test} from "node:test";
import assert from "node:assert/strict";
import {customerRecords,weekDays,localDayKey,validAppointmentRange,intersectAppointments,overlappingIds,nextOrderStatus,closedOrder,orderMatches,groupWorkshopOrders,orderStatuses,orderInFilter,orderStatusOptions,sortWorkshopOrders} from "../lib/workshop-workflow";
import type {Appointment,AppData,WorkOrder} from "../lib/workshop-types";
const apt=(id:string,start:string,end:string,status="BESTAETIGT")=>({id,startsAt:start,endsAt:end,status,customer:{id:"a"}} as Appointment);
test("calendar week starts Monday and spans year boundary",()=>{
 assert.deepEqual(weekDays(new Date(2027,0,1,12)).map(localDayKey),["2026-12-28","2026-12-29","2026-12-30","2026-12-31","2027-01-01","2027-01-02","2027-01-03"]);
});
test("appointment ranges reject invalid or reversed dates and default to one hour",()=>{
 assert.equal(validAppointmentRange("invalid"),null);
 assert.equal(validAppointmentRange("2026-12-23T09:00Z","2026-12-23T09:00Z"),null);
 assert.equal(validAppointmentRange("2026-12-23T09:00Z","2026-12-23T08:00Z"),null);
 assert.equal(validAppointmentRange("2026-12-23T09:00Z")?.to.toISOString(),"2026-12-23T10:00:00.000Z");
});
test("daily calendar includes overnight appointments but excludes those ending at midnight",()=>{
 const a=[apt("overnight","2026-12-22T23:00Z","2026-12-23T01:00Z"),apt("previous","2026-12-22T22:00Z","2026-12-23T00:00Z"),apt("next","2026-12-24T00:00Z","2026-12-24T01:00Z")];
 assert.deepEqual(intersectAppointments(a,new Date("2026-12-23T00:00Z"),new Date("2026-12-24T00:00Z")).map(a=>a.id),["overnight"]);
});
test("overlap warning ignores cancelled, completed and touching appointments",()=>{
 const a=[apt("a","2026-12-23T09:00Z","2026-12-23T10:00Z"),apt("b","2026-12-23T09:30Z","2026-12-23T10:00Z"),apt("c","2026-12-23T10:00Z","2026-12-23T11:00Z"),apt("d","2026-12-23T09:00Z","2026-12-23T11:00Z","STORNIERT"),apt("e","2026-12-23T09:00Z","2026-12-23T11:00Z","ABGESCHLOSSEN")];
 assert.deepEqual(Array.from(overlappingIds(a)).sort(),["a","b"]);
});
test("customer history links by exact ID and respects visible roles",()=>{
 const data={vehicles:[{id:"v",customerId:"a"},{id:"x",customerId:"b"}],appointments:[apt("t","2026-12-23T09:00Z","2026-12-23T10:00Z")],workOrders:[{id:"o",customer:{id:"a"}},{id:"x",customer:{id:"b"}}],invoices:[{id:"i",customer:{id:"a"}},{id:"x",customer:{id:"b"}}]} as AppData;
 assert.deepEqual(customerRecords(data,"a","Admin").orders.map(o=>o.id),["o"]);
 assert.deepEqual(customerRecords(data,"a","Reception").orders,[]);
 assert.deepEqual(customerRecords(data,"a","Mechanic").invoices,[]);
 assert.deepEqual(customerRecords(data,"a","Admin").vehicles.map(v=>v.id),["v"]);
 assert.deepEqual(customerRecords(data,"a","Reception").invoices.map(i=>i.id),["i"]);
});
test("order workflow and search handle status and license plate",()=>{
 assert.equal(nextOrderStatus("WARTET_AUF_TEILE"),"IN_ARBEIT");assert.equal(nextOrderStatus("ABGEHOLT"),undefined);assert.equal(closedOrder("FERTIG"),true);assert.equal(closedOrder("IN_ARBEIT"),false);
 const order={number:"KA-12",customer:{name:"Test Kunde"},vehicle:{licensePlate:"WN AB 123",brand:"Audi",model:"A3"},customerComplaint:"Ölservice"} as WorkOrder;
 assert.equal(orderMatches(order,"wn ab"),true);assert.equal(orderMatches(order,"ölservice"),true);assert.equal(orderMatches(order,"unknown"),false);
});

test("workshop board groups each existing status exactly once without mutating orders",()=>{
 const orders=orderStatuses.map((status,i)=>({id:String(i),status}));
 const lanes=groupWorkshopOrders(orders);
 assert.deepEqual(lanes.map(l=>[l.id,l.orders.map(o=>o.status)]),[
 ["planned",["GEPLANT"]],["accepted",["ANGENOMMEN","DIAGNOSE_LAEUFT"]],["waiting",["WARTET_AUF_TEILE"]],["working",["IN_ARBEIT"]],["ready",["FERTIG","BEZAHLT"]],["collected",["ABGEHOLT"]]
 ]);
 assert.equal(lanes.flatMap(l=>l.orders).length,orders.length);
 assert.equal(orders[0].status,"GEPLANT");
});
test("board shows unknown status separately and keeps empty lanes",()=>{
 const lanes=groupWorkshopOrders([{id:"a",status:"NEU"}]);
 assert.equal(lanes.length,7);
 assert.deepEqual(lanes[6].orders,[{id:"a",status:"NEU"}]);
 assert.equal(groupWorkshopOrders([]).length,6);
});

test("workshop search supports mixed terms and normalized order numbers and plates",()=>{
 const order={number:"KA-2026-000123",customer:{name:"Müller"},vehicle:{licensePlate:"WN AB 123",brand:"Audi",model:"A3"},customerComplaint:"Ölservice",diagnosis:"Sensor",status:"WARTET_AUF_TEILE"} as WorkOrder;
 assert.equal(orderMatches(order,"WN-AB123"),true);
 assert.equal(orderMatches(order,"KA2026000123"),true);
 assert.equal(orderMatches(order,"Mueller Audi"),true);
 assert.equal(orderMatches(order,"oelservice sensor"),true);
 assert.equal(orderMatches(order,"wartet teile"),true);
 assert.equal(orderMatches(order,"BMW 123"),false);
});
test("filters separate open work, ready vehicles and collected vehicles",()=>{
 assert.equal(orderInFilter("WARTET_AUF_TEILE","active"),true);
 assert.equal(orderInFilter("FERTIG","ready"),true);
 assert.equal(orderInFilter("BEZAHLT","ready"),true);
 assert.equal(orderInFilter("ABGEHOLT","ready"),false);
 assert.equal(orderInFilter("ABGEHOLT","collected"),true);
 assert.equal(orderInFilter("GEPLANT","ready"),false);
});
test("mechanics cannot select paid or collected statuses or reopen such orders",()=>{
 assert.deepEqual(orderStatusOptions("BEZAHLT",false),["BEZAHLT"]);
 assert.deepEqual(orderStatusOptions("ABGEHOLT",false),["ABGEHOLT"]);
 assert.equal(orderStatusOptions("IN_ARBEIT",false).includes("BEZAHLT"),false);
 assert.equal(orderStatusOptions("FERTIG",true).includes("ABGEHOLT"),true);
});
test("work order sorting is stable and does not mutate the source",()=>{
 const orders=[{number:"KA-3",createdAt:"2026-12-26",status:"FERTIG"},{number:"KA-1",createdAt:"2026-12-24",status:"GEPLANT"},{number:"KA-2",createdAt:"2026-12-25",status:"IN_ARBEIT"}];
 assert.deepEqual(sortWorkshopOrders(orders,"newest").map(o=>o.number),["KA-3","KA-2","KA-1"]);
 assert.deepEqual(sortWorkshopOrders(orders,"oldest").map(o=>o.number),["KA-1","KA-2","KA-3"]);
 assert.deepEqual(sortWorkshopOrders(orders,"status").map(o=>o.number),["KA-1","KA-2","KA-3"]);
 assert.deepEqual(orders.map(o=>o.number),["KA-3","KA-1","KA-2"]);
});
