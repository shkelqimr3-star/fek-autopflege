import test from "node:test";
import assert from "node:assert/strict";
import {wholeVehicleModels,wholeVehicleBrands,wholeVehicleFamilies,normalizeWholeBrand,localVehicleFamily,searchWholeVehicles,wholeVehicleEmbedUrl} from "../lib/whole-vehicle-3d.ts";
test("whole vehicle catalogue: all models credited and registered with unique IDs",()=>{
 assert.ok(wholeVehicleModels.length>=30);assert.ok(wholeVehicleBrands.length>=10);
 assert.equal(new Set(wholeVehicleModels.map(m=>m.id)).size,wholeVehicleModels.length);
 wholeVehicleModels.forEach(m=>{assert.match(m.id,/^[a-f0-9]{32}$/);assert.equal(new URL(m.sourceUrl).origin,"https://sketchfab.com");assert.ok(m.sourceUrl.endsWith(m.id));assert.equal(m.license,"CC BY");assert.ok(m.author&&m.generation);assert.equal(m.from===null,m.to===null);if(m.from!==null&&m.to!==null)assert.ok(m.from<=m.to);});
});
test("brand and family lookup are local, exact and never substitute a different vehicle",()=>{
 assert.equal(normalizeWholeBrand("VW"),"Volkswagen");assert.equal(normalizeWholeBrand("SKODA"),"Škoda");
 assert.equal(localVehicleFamily("Volkswagen","golf 6"),"Golf");assert.equal(localVehicleFamily("Audi","A3 8P"),"A3");assert.equal(localVehicleFamily("BMW","320d"),"3er");assert.equal(localVehicleFamily("Mercedes-Benz","C250"),"C-Klasse");
 assert.equal(localVehicleFamily("Audi","A8"),"");assert.ok(wholeVehicleFamilies("Volkswagen").includes("Golf"));assert.equal(searchWholeVehicles("Audi","A8").length,0);
 assert.ok(searchWholeVehicles("Volkswagen","Golf").every(m=>m.brand==="Volkswagen"&&m.model==="Golf"));
});
test("known year ranges filter; unknown years stay explicitly unknown",()=>{
 const r=searchWholeVehicles("Volkswagen","Golf",2008);assert.ok(r.some(m=>m.generation.includes("Fotoscan")));assert.ok(!r.some(m=>m.generation.includes("VII")));assert.ok(r.some(m=>m.from===null));
 assert.equal(searchWholeVehicles("Ford","Focus",2020)[0].from,null);
});
test("external viewer is opt-in and accepts only known IDs",()=>{
 const id=wholeVehicleModels[0].id;assert.equal(wholeVehicleEmbedUrl(id,null),null);assert.equal(wholeVehicleEmbedUrl(id,wholeVehicleModels[1].id),null);
 assert.equal(wholeVehicleEmbedUrl("f".repeat(32),"f".repeat(32)),null);assert.equal(wholeVehicleEmbedUrl(id,id),"https://sketchfab.com/models/"+id+"/embed?autostart=1");
});
