import test from "node:test";
import assert from "node:assert/strict";
import {cadModels,cadModelsFor,photoReferences,cadEmbedUrl,cadCategories,searchCadModels} from "../lib/technical-cad-models.ts";
import {systems} from "../lib/technical-library.ts";
test("all seven systems have curated models, unique ids and credits",()=>{
 assert.equal(systems.length,7);
 assert.equal(new Set(cadModels.map(m=>m.id)).size,cadModels.length);
 systems.forEach(s=>assert.ok(cadModelsFor(s.id).length>0,s.id));
 cadModels.forEach(m=>{assert.match(m.id,/^[a-f0-9]{32}$/);assert.equal(new URL(m.sourceUrl).origin,"https://sketchfab.com");assert.ok(m.sourceUrl.endsWith(m.id));assert.equal(m.license,"CC BY");assert.ok(m.author&&m.description);});
});
test("viewer never loads without explicit approval for exact registered model",()=>{
 const id=cadModels[0].id;
 assert.equal(cadEmbedUrl(id,null),null);
 assert.equal(cadEmbedUrl(id,cadModels[1].id),null);
 assert.equal(cadEmbedUrl("https://evil.example","https://evil.example"),null);
 assert.equal(cadEmbedUrl("a".repeat(32),"a".repeat(32)),null);
 assert.equal(cadEmbedUrl(id,id),"https://sketchfab.com/models/"+id+"/embed?autostart=1");
});
test("photo references are credited source pages",()=>{
 for(const p of photoReferences){assert.equal(new URL(p.sourceUrl).origin,"https://commons.wikimedia.org");assert.ok(p.author);assert.match(p.license,/^CC BY-SA /);}
});

test("expanded catalogue has valid categories and unique source IDs",()=>{
 assert.ok(cadModels.length>=80);
 const ids=new Set(cadCategories.map(c=>c.id as string));
 cadModels.forEach(m=>m.systemIds.forEach(id=>assert.ok(ids.has(id),id)));
 cadCategories.forEach(c=>assert.ok(cadModelsFor(c.id).length>0,c.id));
});
test("local search and category/model-type filters combine",()=>{
 assert.equal(searchCadModels("all","").length,cadModels.length);
 assert.ok(searchCadModels("all","turbolader").length>=3);
 assert.ok(searchCadModels("all","oelfilter").some(m=>m.name==="Ölfilter"));
 assert.ok(searchCadModels("all","drosselklappe","3D-Scan").length>=1);
 assert.ok(searchCadModels("transmission","").every(m=>m.systemIds.includes("transmission")));
 assert.equal(searchCadModels("electrical","turbolader").length,0);
 assert.equal(searchCadModels("all","qqq-nope-98273").length,0);
 assert.ok(searchCadModels("all","","3D-Scan").every(m=>m.kind==="3D-Scan"));
});
