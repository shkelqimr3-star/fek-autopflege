import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "crypto";
import { parseSession,hashPassword,verifyPassword,safeEqual } from "../lib/auth";
import { boundedJson,imageData } from "../lib/request-security";
process.env.FEK_AUTH_SECRET="test-only-secret-".repeat(4);
const token=(exp:number)=>{const p=Buffer.from(JSON.stringify({sid:"a".repeat(43),exp})).toString("base64url");return p+"."+createHmac("sha256",process.env.FEK_AUTH_SECRET!).update(p).digest("base64url");};
test("reject forged, malformed, expired and legacy sessions",()=>{assert.equal(parseSession("fake"),null);assert.equal(parseSession(token(Date.now()-1000)),null);assert.equal(parseSession(token(Date.now()+10000)+"x"),null);assert.ok(parseSession(token(Date.now()+10000)));assert.equal(safeEqual("x","y"),false);});
test("async scrypt hashes and validates passwords",async()=>{const h=await hashPassword("test-password");assert.ok(await verifyPassword("test-password",h));assert.equal(await verifyPassword("wrong",h),false);});
test("bounded JSON rejects oversized bodies and wrong types",async()=>{const r=(body:string)=>new Request("http://localhost",{method:"POST",headers:{"content-type":"application/json"},body});assert.deepEqual(await boundedJson(r('{"ok":true}'),100),{ok:true});await assert.rejects(boundedJson(r('{"x":"'+ "a".repeat(200)+'"}'),100));await assert.rejects(boundedJson(r("[]")));});
test("image validation blocks spoofed files and size excess",()=>{assert.throws(()=>imageData("data:image/svg+xml;base64,YQ=="));assert.throws(()=>imageData("data:image/png;base64,YQ=="));assert.throws(()=>imageData("data:image/jpeg;base64,"+"a".repeat(1000),20));});
test("revoked sessions and live roles are checked in the database",async()=>{
 const {readSession,signSession,revokeSession}=await import("../lib/auth");
 const dbGlobal=globalThis as any;
 const sessions=new Map<string,any>();
 const user={id:"test-user",email:"test@example.invalid",name:"Test",role:"ADMIN" as const};
 let currentRole="ADMIN";
 dbGlobal.fekPrisma={authSession:{
  create:async({data}:any)=>{sessions.set(data.id,data);return data;},
  findUnique:async({where}:any)=>{const s=sessions.get(where.id);return s?{...s,user:{...user,role:currentRole}}:null;},
  deleteMany:async({where}:any)=>{sessions.delete(where.id);}
 }};
 try{
  const signed=await signSession(user);
  assert.equal((await readSession(signed))?.role,"ADMIN");
  currentRole="MECHANIC";
  assert.equal((await readSession(signed))?.role,"MECHANIC");
  await revokeSession(signed);assert.equal(await readSession(signed),null);
 }finally{delete dbGlobal.fekPrisma;}
});
test("mechanic receives operational data without invoices, staff, customer contact or photos",async()=>{
 const {loadAppData}=await import("../lib/repository");
 const dbGlobal=globalThis as any;
 const customer={id:"c",name:"Test",phone:"secret",email:"secret",address:"secret",notes:"secret",gdprConsent:true,whatsapp:"secret",vehicles:[]};
 const empty={findMany:async()=>[]};
 const forbidden={findMany:async()=>{throw new Error("forbidden query");}};
 dbGlobal.fekPrisma={customer:{findMany:async()=>[customer]},vehicle:{findMany:async()=>[{id:"v",customer}]},appointment:empty,workOrder:{findMany:async()=>[{id:"o",status:"GEPLANT",customer,vehicle:{licensePlate:"T-1",brand:"Test",model:"Test"},photoBefore:"secret"}],count:async()=>0},invoice:forbidden,part:{findMany:async(args:any)=>{assert.equal(args.select.purchasePrice,undefined);return [{id:"p",name:"Test",sku:"T",quantity:1,sellingPrice:20,lowStockAt:1,purchasePrice:10}]}},reminder:empty,inspection:empty,inspectionPackage:empty,portalRequest:forbidden,staffUser:forbidden,companySettings:{findFirst:async()=>({taxNumber:"secret",logoDataUrl:"secret"})}};
 try{
  const d=await loadAppData("MECHANIC");
  assert.equal(Object.hasOwn(d.parts[0],"purchasePrice"),false);assert.equal(d.parts[0].sellingPrice,20);
  assert.deepEqual(d.invoices,[]);assert.deepEqual(d.staff,[]);assert.equal(d.metrics.monthlyRevenue,0);
  assert.equal(d.customers[0].phone,"");assert.equal(d.vehicles[0].customer?.email,"");assert.equal(d.workOrders[0].photoBefore,"");assert.equal(d.settings.taxNumber,"");
 }finally{delete dbGlobal.fekPrisma;}
});
