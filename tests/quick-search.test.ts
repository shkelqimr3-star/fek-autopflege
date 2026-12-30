import test from "node:test";
import assert from "node:assert/strict";
import {createQuickSearch, quickSearch} from "../lib/quick-search";
import type {AppData} from "../lib/workshop-types";
const vehicle={id:"v1",brand:"Audi",model:"A3",licensePlate:"WN-AA 1805",vin:"WVWZZZ1KZ8W123456",hsn:"0588",tsn:"ABC",customer:{name:"Müller"}};
const customer={id:"c1",name:"Müller",phone:"+49 123 456",email:"test@example.invalid",vehicles:[vehicle]};
const order={id:"o1",number:"KA-2026-000001",customer,vehicle,customerComplaint:"Bremsen erneuern"};
const part={id:"p1",name:"Bremsscheibe",sku:"BREM-001",oeNumber:"8P0 615 301",ean:"4000000000000",quantity:4,sellingPrice:25,lowStockAt:1};
const data={customers:[customer],vehicles:[vehicle],workOrders:[order],parts:[part]} as unknown as AppData;
const allowed=["customers","vehicles","orders","inventory"];
test("global search supports formatted plates, phone, VIN, order and article identifiers",()=>{
 assert.ok(quickSearch(data,"WNAA1805",allowed).hits.some(x=>x.id==="v1"));
 assert.equal(quickSearch(data,"49123456",allowed).hits[0].id,"c1");
 assert.ok(quickSearch(data,"WVWZZZ1KZ8W123456",allowed).hits.some(x=>x.id==="v1"));
 assert.equal(quickSearch(data,"KA2026000001",allowed).hits[0].id,"o1");
 assert.equal(quickSearch(data,"8P0615301",allowed).hits[0].id,"p1");
 assert.ok(quickSearch(data,"audi a3",allowed).hits.some(x=>x.id==="v1"));
 assert.ok(quickSearch(data,"muller",allowed).hits.some(x=>x.id==="c1"));
});
test("search respects visible role modules; results do not include hidden raw fields",()=>{
 const r=quickSearch(data,"Müller",["vehicles"]);
 assert.deepEqual(r.hits,[{kind:"vehicles",id:"v1",title:"Audi A3",subtitle:"WN-AA 1805 · Müller"}]);
 assert.equal(quickSearch(data,"BREM-001",["vehicles"]).total,0);
 assert.equal(quickSearch(data,"test@example.invalid",["vehicles"]).total,0);
 assert.equal(quickSearch(data,"a",allowed).total,0);
});
test("results are bounded per category without hiding the total",()=>{
 const many={...data,parts:Array.from({length:8},(_,i)=>({...part,id:"p"+i,sku:"BREM-"+i}))};
 const r=quickSearch(many,"BREM",["inventory"]);
 assert.equal(r.total,8);assert.equal(r.hits.length,4);
});

test("reused search index preserves role limits, fresh stock and independent hits", () => {
  const search = createQuickSearch(data, allowed);
  const first = search("BREM-001");
  first.hits[0].title = "modified";
  assert.equal(search("brem-001").hits[0].title, part.name);
  assert.equal(search("  ").total, 0);
  assert.equal(search("muller").total, 3);
  assert.equal(createQuickSearch(data, ["vehicles"])("brem").total, 0);
  const updated = createQuickSearch({...data, parts: [{...part, quantity: 0}]}, allowed);
  assert.match(updated("brem").hits.find(hit => hit.id === "p1")!.subtitle, /0 Stk/);
});
