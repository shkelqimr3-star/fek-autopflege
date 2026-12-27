import test from "node:test";
import assert from "node:assert/strict";
import {catalogueQuery,catalogueEntryLabel} from "../lib/vehicle-catalogue";
import {searchSharedCatalogue,sharedCatalogueCount} from "../lib/shared-vehicle-catalogue";
test("shared public catalogue has actual model and variant entries with attributed sources",()=>{
 assert.ok(sharedCatalogueCount>=415);
 const rows=searchSharedCatalogue(catalogueQuery({brand:"AUDI",model:"A3"}));
 assert.ok(rows.some(e=>e.source==="autoseeker.eu"&&e.publicInfo?.sourceUrl==="https://autoseeker.eu/en/data/"));
 assert.ok(rows.some(e=>e.source==="cardata.wiki"&&e.publicInfo?.variant?.includes("FSI")));
 assert.ok(rows.every(e=>!e.fields.vin&&!e.fields.licensePlate&&!e.fields.firstRegistration&&!e.fields.hsn&&!e.fields.tsn));
});
test("shared catalogue does not invent an exact FIN or German key mapping",()=>{
 assert.deepEqual(searchSharedCatalogue(catalogueQuery({prefix:"WAUZZZ8PX6"})),[]);
 assert.deepEqual(searchSharedCatalogue(catalogueQuery({hsn:"0588",tsn:"ABC"})),[]);
});
test("older A3 engine variants can be narrowed by public year range and technical data",()=>{
 const rows=searchSharedCatalogue(catalogueQuery({brand:"audi",model:"A3",year:"2005",powerKw:"110",displacementCc:"1984",fuelType:"Benzin"}));
 assert.ok(rows.some(e=>e.fields.powerKw==="110"&&e.fields.displacementCc==="1984"&&e.source==="cardata.wiki"));
 assert.ok(rows.every(e=>e.publicInfo&&e.publicInfo.yearFrom<=2005&&e.publicInfo.yearTo!>=2005));
 assert.ok(rows.every(e=>!e.fields.firstRegistration));
});
test("model-level representative PS is never applied as exact kW",()=>{
 const rows=searchSharedCatalogue(catalogueQuery({brand:"Alfa Romeo",model:"Giulia"}));
 const model=rows.find(e=>e.source==="autoseeker.eu")!;
 assert.ok(model.publicInfo?.powerPs);
 assert.equal(model.fields.powerKw,undefined);
 assert.ok(catalogueEntryLabel(model).includes("Beispielmotor"));
 assert.ok(!searchSharedCatalogue(catalogueQuery({brand:"Alfa Romeo",model:"Giulia",powerKw:"206"})).some(e=>e.source==="autoseeker.eu"));
});
test("Golf VI older model variants present and approximate kW does not populate form",()=>{
 const rows=searchSharedCatalogue(catalogueQuery({brand:"Volkswagen",model:"Golf VI",year:"2008",powerKw:"59"}));
 assert.ok(rows.length>0);
 assert.ok(rows.every(e=>e.source==="cardata.wiki"&&e.fields.powerKw===undefined&&catalogueEntryLabel(e).includes("≈")));
});
