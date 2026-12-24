import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { hashPassword, verifyPassword } from "../lib/auth";
const secret = "checkin-password-test-secret".repeat(4);
process.env.FEK_AUTH_SECRET = secret;
const payload = Buffer.from(JSON.stringify({sid:"c".repeat(43),exp:Date.now()+600_000})).toString("base64url");
const token = payload+"."+createHmac("sha256",secret).update(payload).digest("base64url");
let authenticated = true;
let role = "ADMIN";
let hash = "";
let sessionRevocations = 0;
let rateCount = 1;
let conflict = false;
let order = { id:"order-1", number:"KA-TEST", vehicleId:"vehicle-1", status:"GEPLANT", invoice:null as null|{id:string} };
const db:any = {
  $queryRaw:async()=>[{count:rateCount}],
  rateLimit:{deleteMany:async()=>({count:0})},
  authSession:{
    findUnique:async()=>authenticated?{expiresAt:new Date(Date.now()+60_000),user:{id:"user",role,name:"Test",email:"test@example.invalid"}}:null,
    deleteMany:async({where}:any)=>{if(where.userId){assert.equal(where.userId,"user");sessionRevocations++;authenticated=false;}return {count:1}}
  },
  staffUser:{
    findUnique:async()=>({passwordHash:hash}),
    updateMany:async({where,data}:any)=>{assert.equal(where.id,"user");if(conflict||where.passwordHash!==hash)return {count:0};hash=data.passwordHash;return {count:1}}
  },
  workOrder:{
    findMany:async({select}:any)=>{assert.deepEqual(Object.keys(select).sort(),["id","number","status","vehicleId"]);return [{id:order.id,number:order.number,status:order.status,vehicleId:order.vehicleId}];},
    updateMany:async({where,data}:any)=>{assert.equal(where.status,"GEPLANT");assert.deepEqual(where.invoice,{is:null});if(where.id!==order.id||order.status!==where.status||order.invoice)return {count:0};order.status=data.status;return {count:1};},
    findUnique:async({where}:any)=>where.id===order.id?order:null
  },
  $transaction:async(fn:any)=>fn(db)
};
(globalThis as any).fekPrisma=db;
mock.module(require.resolve("next/headers"),{namedExports:{cookies:()=>({get:()=>({value:token})})}});
const request=(path:string,body:unknown)=>new Request("http://localhost"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
test("check-in stores planned -> accepted, repeated check-in is idempotent and completed/invoiced orders cannot reopen",async()=>{
 const {POST}=await import("../app/api/checkin/route");
 authenticated=true;
 const run=()=>POST(request("/api/checkin",{orderId:order.id}));
 assert.equal((await run()).status,200);assert.equal(order.status,"ANGENOMMEN");
 assert.equal((await run()).status,200);
 for(const status of ["DIAGNOSE_LAEUFT","IN_ARBEIT","FERTIG","ABGEHOLT","BEZAHLT"]){order.status=status;assert.equal((await run()).status,409);assert.equal(order.status,status)}
 order.status="GEPLANT";order.invoice={id:"invoice"};assert.equal((await run()).status,409);assert.equal(order.status,"GEPLANT");order.invoice=null;
});
test("check-in list is minimal, reception can accept a planned order; no anonymous access",async()=>{
 const {GET,POST}=await import("../app/api/checkin/route");
 role="RECEPTION";authenticated=true;order.status="GEPLANT";
 const list=await (await GET()).json();assert.deepEqual(Object.keys(list.orders[0]).sort(),["id","number","status","vehicleId"]);
 assert.equal((await POST(request("/api/checkin",{orderId:order.id}))).status,200);
 authenticated=false;assert.equal((await GET()).status,401);assert.equal((await POST(request("/api/checkin",{orderId:order.id}))).status,401);
});
test("password change requires login, valid current password, strong distinct new password; rate limited",async()=>{
 const {POST}=await import("../app/api/auth/password/route");
 hash=await hashPassword("current-pass-1");sessionRevocations=0;
 const run=(currentPassword:string,newPassword:string)=>POST(request("/api/auth/password",{currentPassword,newPassword,userId:"other"}));
 authenticated=false;assert.equal((await run("current-pass-1","new-long-pass-1")).status,401);
 authenticated=true;assert.equal((await run("wrong-pass","new-long-pass-1")).status,403);
 assert.equal((await run("current-pass-1","short")).status,400);
 assert.equal((await run("current-pass-1","current-pass-1")).status,400);
 rateCount=6;assert.equal((await run("current-pass-1","new-long-pass-1")).status,429);rateCount=1;
 assert.equal(sessionRevocations,0);assert.ok(await verifyPassword("current-pass-1",hash));
 conflict=true;assert.equal((await run("current-pass-1","new-long-pass-1")).status,409);conflict=false;
 const r=await run("current-pass-1","new-long-pass-1");assert.equal(r.status,200);assert.match(r.headers.get("set-cookie")||"",/Max-Age=0/);
 assert.equal(sessionRevocations,1);assert.equal(await verifyPassword("current-pass-1",hash),false);assert.equal(await verifyPassword("new-long-pass-1",hash),true);
 assert.equal((await run("new-long-pass-1","another-long-pass")).status,401);
});
