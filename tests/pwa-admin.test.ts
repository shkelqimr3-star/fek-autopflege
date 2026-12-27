import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const manifest=JSON.parse(readFileSync("public/fek-admin.webmanifest","utf8"));
const worker=readFileSync("public/fek-admin-sw.js","utf8");
test("manifest opens only the admin app with standalone mode and real PNG icons",()=>{
 assert.equal(manifest.id,"/admin");assert.equal(manifest.start_url,"/admin");assert.equal(manifest.scope,"/admin");assert.equal(manifest.display,"standalone");
 for(const icon of manifest.icons){const bytes=readFileSync("public"+icon.src);assert.equal(bytes.subarray(1,4).toString(),"PNG");const [w,h]=icon.sizes.split("x").map(Number);assert.equal(bytes.readUInt32BE(16),w);assert.equal(bytes.readUInt32BE(20),h);}
 const apple=readFileSync("public/pwa/fek-180.png");assert.equal(apple.readUInt32BE(16),180);
});
function workerHarness(online:boolean){
 const listeners:Record<string,(event:unknown)=>void>={};
 let calls=0;
 runInNewContext(worker,{URL,Response,self:{location:{origin:"https://fek.example"},addEventListener:(name:string,handler:(event:unknown)=>void)=>{listeners[name]=handler;}},fetch:async (_request:unknown,init:RequestInit)=>{calls++;assert.equal(init.cache,"no-store");if(!online)throw Error("offline");return new Response("live content");}});
 const request=(path:string,method="GET",mode="navigate")=>{let response:Promise<Response>|undefined;listeners.fetch({request:{url:new URL(path,"https://fek.example").href,method,mode},respondWith:(r:Promise<Response>)=>{response=r;}});return response;};
 return {request,calls:()=>calls};
}
test("worker bypasses API, client site, assets, mutations and external requests",()=>{
 const h=workerHarness(true);for(const [path,method,mode] of [["/api/data","GET","navigate"],["/","GET","navigate"],["/admin","POST","navigate"],["/admin","GET","cors"],["/_next/static/x","GET","no-cors"],["https://other.example/admin","GET","navigate"]])assert.equal(h.request(path,method,mode),undefined);assert.equal(h.calls(),0);
});
test("admin navigation is live only and offline response has no private data",async ()=>{
 const live=workerHarness(true);assert.equal(await (await live.request("/admin"))?.text(),"live content");
 const offline=workerHarness(false);const response=await offline.request("/admin");assert.equal(response?.status,503);assert.equal(response?.headers.get("Cache-Control"),"no-store");assert.match(await response!.text(),/Keine Verbindung/);assert.equal(offline.calls(),1);
});
