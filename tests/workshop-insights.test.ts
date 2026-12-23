import { test } from "node:test";
import assert from "node:assert/strict";
import { exactSku, stockSuggestions, materialUsage, vehicleActivity, daysUntil } from "../lib/workshop-insights";
import type { AppData, Vehicle, WorkOrder } from "../lib/workshop-types";
import type { Part } from "../components/inventory";

const part=(id:string,sku:string,quantity:number,lowStockAt:number):Part=>({id,sku,name:id,quantity,lowStockAt,purchasePrice:10,sellingPrice:20});
test("purchase proposals include depleted and threshold stock, not healthy items",()=>{
 const suggestions=stockSuggestions([part("healthy","A",9,4),part("low","B",4,4),part("empty","C",0,0)]);
 assert.deepEqual(suggestions.map(s=>[s.part.id,s.target,s.quantity]),[["empty",1,1],["low",8,4]]);
});
test("barcode lookup prefers exact identifiers, preserves leading zeros and rejects ambiguity",()=>{
 const parts=[part("a","00012",2,3),part("b","abc",3,2),part("c","ABC",1,2)];
 assert.equal(exactSku(parts," 00012\n")?.id,"a");
 assert.equal(exactSku(parts,"12"),undefined);
 assert.equal(exactSku(parts,"ABC")?.id,"c");
 assert.equal(exactSku(parts,"Abc"),undefined);
});
const vehicle=(id:string)=>({id,licensePlate:id,brand:"Test",model:"Car",customerId:"customer",mileage:1,year:2020,fuelType:"Benzin",tuvDate:"2027-01-01"} as Vehicle);
const makeOrder=(id:string,v:Vehicle,qty:number)=>({id,number:id,vehicle:v,parts:[{partId:"part",quantity:qty,name:"Part",id:id+"-1",unitPrice:1},{partId:"different",quantity:9,name:"Other",id:id+"-2",unitPrice:1}],status:"FERTIG",createdAt:"2026-01-01",customerComplaint:"Test"} as WorkOrder);
test("material usage totals only positions linked to the requested article",()=>{
 const results=materialUsage("part",[makeOrder("o1",vehicle("v1"),3),makeOrder("o2",vehicle("v2"),2)]);
 assert.equal(results.reduce((sum,row)=>sum+row.quantity,0),5);
 assert.equal(materialUsage("absent",[makeOrder("o1",vehicle("v1"),3)]).length,0);
});
test("vehicle records use vehicle identity, not shared customers, and respect roles",()=>{
 const v1=vehicle("v1"),v2=vehicle("v2");
 const d={appointments:[{id:"a1",vehicle:v1,startsAt:"2026-05-01",title:"Termin",status:"BESTAETIGT"},{id:"a2",vehicle:v2,startsAt:"2026-05-02",title:"Other",status:"GEPLANT"}],workOrders:[makeOrder("o1",v1,2),makeOrder("o2",v2,3)],inspections:[{id:"i1",vehicle:v1,createdAt:"2026-06-01",reportNumber:"I1",package:{name:"Check"}}],invoices:[{id:"r1",number:"R1",workOrder:{vehicleId:v1.id},issuedAt:"2026-07-01",type:"Rechnung"},{id:"r2",number:"R2",workOrder:{vehicleId:v2.id},issuedAt:"2026-07-02",type:"Rechnung"},{id:"no-relation",number:"R3",issuedAt:"2026-07-03",type:"Rechnung"}]} as unknown as AppData;
 assert.deepEqual(vehicleActivity(d,v1,"Admin").map(a=>a.id),["r1","i1","a1","o1"]);
 assert.deepEqual(vehicleActivity(d,v1,"Mechanic").map(a=>a.id),["i1","a1","o1"]);
 assert.deepEqual(vehicleActivity(d,v1,"Reception").map(a=>a.id),["r1","a1"]);
});
test("service dates handle missing, overdue and upcoming dates",()=>{
 const now=new Date(2026,11,23,12);
 assert.equal(daysUntil(new Date(2026,11,22,12).toISOString(),now),-1);
 assert.equal(daysUntil(new Date(2026,11,23,23).toISOString(),now),0);
 assert.equal(daysUntil(new Date(2026,11,24,12).toISOString(),now),1);
 assert.equal(daysUntil("invalid",now),null);
 assert.equal(daysUntil(undefined,now),null);
});
