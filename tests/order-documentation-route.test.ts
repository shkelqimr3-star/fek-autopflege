import {test,mock} from "node:test";
import assert from "node:assert/strict";
import {createHmac,randomUUID} from "node:crypto";
import {documentationPermissions} from "../lib/order-documentation";
const secret="doc-qa-secret".repeat(4);process.env.FEK_AUTH_SECRET=secret;
const part=Buffer.from(JSON.stringify({sid:"d".repeat(43),exp:Date.now()+600000})).toString("base64url");
const token=part+"."+createHmac("sha256",secret).update(part).digest("base64url");
let role="ADMIN",authenticated=true;
let orderStatus="GEPLANT",invoice=false;
let acceptance:any=null,photos:any[]=[];
const orderId="order-1";
const PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aC/kAAAAASUVORK5CYII=";
const db:any={
 authSession:{findUnique:async()=>authenticated?{expiresAt:new Date(Date.now()+60_000),user:{id:"actor-1",name:"Test",email:"test@example.invalid",role}}:null,deleteMany:async()=>({count:0})},
 rateLimit:{deleteMany:async()=>({count:0})},
 $queryRaw:async()=>[{count:1}],
 workOrder:{findUnique:async({where}:any)=>where.id===orderId?{id:orderId,status:orderStatus,invoice:invoice?{id:"invoice"}:null,acceptance}:null},
 workOrderAcceptance:{
  findUnique:async()=>acceptance,
  upsert:async({create,update}:any)=>{acceptance={...(acceptance?{...acceptance,...update}:create),updatedAt:new Date()};return acceptance;}
 },
 workOrderPhoto:{
  findUnique:async({where}:any)=>photos.find(p=>p.id===where.id)||null,
  findFirst:async({where}:any)=>photos.find(p=>p.id===where.id&&p.workOrderId===where.workOrderId)||null,
  findMany:async({where,select}:any)=>photos.filter(p=>p.workOrderId===where.workOrderId&&(!where.phase||p.phase===where.phase)).map(p=>Object.fromEntries(Object.keys(select).map(k=>[k,p[k]]))),
  count:async({where}:any)=>photos.filter(p=>p.workOrderId===where.workOrderId&&p.phase===where.phase).length,
  create:async({data}:any)=>{photos.push({...data,createdAt:new Date()});return data;},
  delete:async({where}:any)=>{photos=photos.filter(p=>p.id!==where.id);return {};}
 },
 $transaction:async(fn:any)=>fn({...db,$queryRaw:async()=>[{id:orderId}]})
};
(globalThis as any).fekPrisma=db;
mock.module(require.resolve("next/headers"),{namedExports:{cookies:()=>({get:()=>({value:token})})}});
const base="http://localhost/api/orders/documentation";
const get=async(query="")=>(await import("../app/api/orders/documentation/route")).GET(new Request(base+"?orderId="+orderId+query));
const post=async(body:any)=>(await import("../app/api/orders/documentation/route")).POST(new Request(base,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderId,...body})}));
const photo=(phase="BEFORE",id="photo-"+randomUUID())=>({action:"photo",phase,photoId:id,image:PNG});
function reset(){role="ADMIN";authenticated=true;orderStatus="GEPLANT";invoice=false;photos=[];acceptance=null;}
test("documentation permissions protect signed acceptance, completed or invoiced work, and restrict reception and mechanics",()=>{
 assert.equal(documentationPermissions("ADMIN","GEPLANT",false,false).before,true);
 assert.equal(documentationPermissions("ADMIN","GEPLANT",false,true).before,false);
 assert.equal(documentationPermissions("ADMIN","FERTIG",false,true).after,true);
 assert.equal(documentationPermissions("ADMIN","BEZAHLT",false,false).after,false);
 assert.equal(documentationPermissions("ADMIN","IN_ARBEIT",true,false).after,false);
 assert.equal(documentationPermissions("MECHANIC","GEPLANT",false,false).sign,false);
 assert.equal(documentationPermissions("RECEPTION","IN_ARBEIT",false,false).after,false);
});
test("photo upload limits, idempotency, exact order binding, no public or bulk image exposure",async()=>{
 reset();
 authenticated=false;assert.equal((await get()).status,401);assert.equal((await post(photo())).status,401);authenticated=true;
 const first=photo();assert.equal((await post(first)).status,200);assert.equal((await post(first)).status,200);assert.equal(photos.length,1);
 for(let i=0;i<4;i++)assert.equal((await post(photo())).status,200);
 assert.equal((await post(photo())).status,400);
 assert.equal((await post({...photo(),image:"data:image/svg+xml;base64,YQ=="})).status,400);
 const doc=await (await get()).json();assert.equal(doc.photos.length,5);assert.equal(doc.photos[0].imageData,undefined);
 const image=await get("&photoId="+first.photoId);assert.equal(image.status,200);assert.equal(image.headers.get("Content-Type"),"image/png");assert.equal(image.headers.get("Cache-Control"),"private, no-store");
 assert.equal((await post({action:"removePhoto",photoId:first.photoId})).status,200);assert.equal(photos.length,4);
 assert.equal((await get("&photoId=missing")).status,404);
});
test("save note and sign acceptance once, reject stale note or photo snapshot, role restrict signature asset",async()=>{
 reset();const before=photo();assert.equal((await post(before)).status,200);
 assert.equal((await post({action:"note",notes:"Scratch",version:null})).status,200);
 const version=acceptance.updatedAt.toISOString();
 const sign={action:"sign",notes:"Scratch",version,signerName:"Synthetic test",signature:PNG,confirmed:true,photoIds:[before.photoId]};
 assert.equal((await post({...sign,photoIds:[]})).status,409);
 assert.equal((await post({...sign,confirmed:false})).status,400);
 assert.equal((await post({...sign,version:null})).status,409);
 role="MECHANIC";assert.equal((await post(sign)).status,403);
 role="RECEPTION";assert.equal((await post(sign)).status,200);assert.ok(acceptance.signedAt);
 assert.equal((await post({action:"note",notes:"Altered",version:acceptance.updatedAt.toISOString()})).status,403);
 assert.equal((await post(photo())).status,403);assert.equal((await post({action:"removePhoto",photoId:before.photoId})).status,403);
 assert.equal((await post(sign)).status,403);
 role="MECHANIC";assert.equal((await get("&signature=1")).status,403);const doc=await(await get()).json();assert.equal(doc.acceptance.signerName,null);assert.equal(doc.acceptance.signatureData,undefined);
 role="ADMIN";assert.equal((await get("&signature=1")).status,200);
 orderStatus="FERTIG";const after=photo("AFTER");assert.equal((await post(after)).status,200);
 role="RECEPTION";assert.equal((await get("&photoId="+after.photoId)).status,404);assert.equal((await post(photo("AFTER"))).status,403);
 role="ADMIN";invoice=true;assert.equal((await post(photo("AFTER"))).status,403);
});
