import test from "node:test";
import assert from "node:assert/strict";
import {cadModels,cadModelsFor,photoReferences,cadEmbedUrl} from "../lib/technical-cad-models.ts";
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
