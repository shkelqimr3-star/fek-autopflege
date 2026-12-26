import test from "node:test";
import assert from "node:assert/strict";
import {normalizePartCatalogue,partSearchText,validGtin} from "../lib/part-catalogue";
import {resolveInventoryCode} from "../lib/inventory-barcode";
const parts=[
  {id:"a",sku:"FEK-1",name:"Test filter",ean:"4006381333931",manufacturer:"Bosch",manufacturerNumber:"B-123",oeNumber:"OE-1"},
  {id:"b",sku:"FEK-2",name:"Test filter variant",ean:"012345678905",manufacturer:"MANN",manufacturerNumber:"M-124",oeNumber:"OE-1"}
];
test("EAN checksum and leading-zero preservation",()=>{
  assert.equal(validGtin("4006381333931"),true);
  assert.equal(validGtin("012345678905"),true);
  assert.equal(validGtin("4006381333932"),false);
  assert.deepEqual(normalizePartCatalogue({ean:" 012345678905 "}),{ean:"012345678905"});
  assert.throws(()=>normalizePartCatalogue({ean:"not-a-gtin"}));
});
test("optional fields do not erase existing catalog identifiers on partial update",()=>{
  assert.deepEqual(normalizePartCatalogue({}),{});
  assert.deepEqual(normalizePartCatalogue({manufacturer:"  Bosch ",oeNumber:""}),{manufacturer:"Bosch",oeNumber:null});
  assert.throws(()=>normalizePartCatalogue({manufacturerNumber:"x".repeat(129)}));
  assert.throws(()=>normalizePartCatalogue({manufacturer:42}));
});
test("lookup via EAN, internal SKU, manufacturer article number",()=>{
  for (const code of ["4006381333931","FEK-1","b-123"]){
    const result=resolveInventoryCode(parts,code);
    assert.equal(result.status,"found");
    if(result.status==="found")assert.equal(result.part.id,"a");
  }
  assert.equal(resolveInventoryCode(parts,"OE-1").status,"ambiguous");
  assert.equal(resolveInventoryCode(parts,"Bosch").status,"missing");
});
test("different articles sharing a scan code never auto-select",()=>{
  assert.equal(resolveInventoryCode([parts[0],{...parts[1],ean:parts[0].ean}],parts[0].ean).status,"ambiguous");
  assert.equal(resolveInventoryCode([parts[0],{...parts[1],sku:parts[0].ean}],parts[0].ean).status,"ambiguous");
});
test("search includes all identifiers and old articles still work",()=>{
  for(const field of ["fek-1","4006381333931","bosch","oe-1","b-123"])assert.ok(partSearchText(parts[0]).includes(field));
  assert.equal(resolveInventoryCode([{sku:"LEGACY-001"}],"LEGACY-001").status,"found");
  assert.equal(partSearchText({name:"Old item",sku:"X"}),"old item x");
});
