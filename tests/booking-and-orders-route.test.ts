import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { berlinBookingDate, storedBookingDate, berlinDayBounds } from "../lib/booking-time";

const secret = "booking-orders-test-secret".repeat(4);
process.env.FEK_AUTH_SECRET = secret;
const payload = Buffer.from(JSON.stringify({sid:"b".repeat(43),exp:Date.now()+600_000})).toString("base64url");
const token = payload+"."+createHmac("sha256",secret).update(payload).digest("base64url");
type Role="ADMIN"|"MECHANIC"|"RECEPTION";
let role:Role="ADMIN";
let authenticated=true;
const requestFixture={id:"booking-1",status:"ANGEFRAGT",customerName:"Test",phone:"0123456789",email:"test@example.invalid",vehicleBrand:"VW",vehicleModel:"Golf",licensePlate:"TEST-1",mileage:100,serviceType:"KFZ-Service",preferredDate:new Date("2031-01-15T12:00:00Z"),preferredTime:"12:00",gdprConsent:true,message:"Test",photos:"[]"};
const customerFixture={id:"customer-1",phone:requestFixture.phone,email:requestFixture.email};
const vehicleFixture={id:"vehicle-1",customerId:customerFixture.id,licensePlate:requestFixture.licensePlate};
function initialState(){
  return {booking:{...requestFixture},customers:[{...customerFixture}],vehicles:[{...vehicleFixture}],appointments:[] as any[],orders:[] as any[],parts:[{id:"part-1",quantity:5,purchasePrice:10,sellingPrice:20}],sequence:1,hasSettings:true,failOrder:false,publicRequests:[] as any[]};
}
let state=initialState();
let transactionCount=0;
function reset(nextRole:Role="ADMIN"){state=initialState();role=nextRole;transactionCount=0;authenticated=true;}
const tx = {
  customer:{
    findUnique:async({where}:any)=>state.customers.find(c=>c.id===where.id)||null,
    findMany:async({where}:any)=>state.customers.filter(c=>where.OR.some((m:any)=>m.phone===c.phone||m.email===c.email)),
    create:async({data}:any)=>{const c={id:"new-customer",...data};state.customers.push(c);return c;}
  },
  vehicle:{
    findUnique:async({where}:any)=>state.vehicles.find(v=>where.id?v.id===where.id:v.licensePlate===where.licensePlate)||null,
    create:async({data}:any)=>{const v={id:"new-vehicle",...data};state.vehicles.push(v);return v;}
  },
  companySettings:{
    findFirst:async()=>state.hasSettings?{id:"settings"}:null,
    update:async(args:any)=>{assert.deepEqual(args.data,{nextOrderNumber:{increment:1}});return {nextOrderNumber:++state.sequence};}
  },
  portalRequest:{
    updateMany:async({where,data}:any)=>{
      if(where.status===undefined && data.photos!==undefined){if(state.booking.id!==where.id)return {count:0};state.booking.photos=data.photos;return {count:1};}
      assert.ok(["ANGEFRAGT","ANGEBOT_ANGEFRAGT"].includes(where.status));
      if(state.booking.id!==where.id||state.booking.status!==where.status)return {count:0};
      state.booking.status=data.status;return {count:1};
    },
    findUnique:async({where}:any)=>state.booking.id===where.id?state.booking:null,
    findMany:async()=>state.booking.photos!=="[]" ? [{id:state.booking.id,customerName:state.booking.customerName,vehicleBrand:state.booking.vehicleBrand,vehicleModel:state.booking.vehicleModel,serviceType:state.booking.serviceType,status:state.booking.status,createdAt:new Date()}]:[],
    findUniqueOrThrow:async({where}:any)=>{assert.equal(where.id,state.booking.id);return state.booking;},
    create:async({data}:any)=>{state.publicRequests.push(data);return {id:"new-booking"};}
  },
  appointment:{create:async({data}:any)=>{state.appointments.push(data);return data;},findUnique:async()=>state.appointments[0]??null,update:async({data}:any)=>{Object.assign(state.appointments[0],data);return state.appointments[0];}},
  workOrder:{
    create:async({data}:any)=>{if(state.failOrder)throw Error("simulated write failure");state.orders.push(data);return data;},
    findUnique:async()=>({completedAt:null}),
    update:async({data}:any)=>{state.orders.push(data);return data;}
  },
  part:{
    update:async({data}:any)=>{Object.assign(state.parts[0],data);return state.parts[0];},
    updateMany:async({data}:any)=>{state.parts[0].quantity+=data.quantity.increment;return {count:1};}
  }
};
// Serialized mock transactions with snapshot rollback. This exercises the
// actual handler and its compare-and-set; it does not prove PostgreSQL locking.
let queue=Promise.resolve();
const db={
  ...tx,
  authSession:{findUnique:async()=>({expiresAt:new Date(Date.now()+60_000),user:{id:"user",role,name:"Test",email:"test@example.invalid"}}),deleteMany:async()=>({count:0})},
  rateLimit:{deleteMany:async()=>({count:0})},
  $queryRaw:async()=>[{count:1}],
  $transaction:async(run:(transaction:typeof tx)=>Promise<any>)=>{
    transactionCount++;
    const prior=queue;let release!:()=>void;queue=new Promise<void>(r=>{release=r;});
    await prior;const snapshot=structuredClone(state);
    try{return await run(tx);}catch(e){state=snapshot;throw e;}finally{release();}
  }
};
mock.module(require.resolve("../lib/db"),{namedExports:{getDb:()=>db}});
mock.module(require.resolve("next/headers"),{namedExports:{cookies:()=>({get:()=>authenticated?({value:token}):undefined})}});
const request=(method:string,path:string,body:unknown)=>new Request("http://localhost"+path,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
async function records(method:"POST"|"PUT",kind:string,values:Record<string,string>){
  const handlers=await import("../app/api/records/route");
  return handlers[method](request(method,"/api/records",{kind,id:kind==="part"?"part-1":"order-1",values}));
}
async function patch(action:string,id="booking-1"){
  const {PATCH}=await import("../app/api/booking/requests/route");
  return PATCH(request("PATCH","/api/booking/requests",{id,action}));
}
test("MECHANIC can change stock but not purchase/selling price, mixed payload or create part; ADMIN can edit",async()=>{
  reset("MECHANIC");
  for(const values of [{purchasePrice:"5"},{sellingPrice:"5"},{delta:"1",sellingPrice:"5"},{name:"changed"}])
    assert.equal((await records("PUT","part",values as unknown as Record<string,string>)).status,403);
  assert.equal((await records("POST","part",{name:"x"})).status,403);
  assert.equal(state.parts[0].purchasePrice,10);
  assert.equal((await records("PUT","part",{delta:"2"})).status,200);
  assert.equal(state.parts[0].quantity,7);
  role="ADMIN";
  assert.equal((await records("PUT","part",{purchasePrice:"15"})).status,200);
  assert.equal(state.parts[0].purchasePrice,15);
});
test("MECHANIC cannot mark orders BEZAHLT or ABGEHOLT via POST or PUT; ADMIN can",async()=>{
  reset("MECHANIC");
  for(const status of ["BEZAHLT","ABGEHOLT"]){
    assert.equal((await records("PUT","order",{status})).status,403);
    assert.equal((await records("POST","order",{status})).status,403);
  }
  assert.equal(state.orders.length,0);
  assert.equal((await records("PUT","order",{status:"FERTIG"})).status,200);
  role="ADMIN";
  assert.equal((await records("PUT","order",{status:"BEZAHLT"})).status,200);
  assert.equal(state.orders.at(-1).status,"BEZAHLT");
});
test("POST order and PATCH convert share the atomic sequence, ignore custom number",async()=>{
  reset();
  const values={customerId:customerFixture.id,vehicleId:vehicleFixture.id,number:"caller-supplied"};
  assert.equal((await records("POST","order",values)).status,200);
  assert.equal((await records("POST","order",values)).status,200);
  assert.equal((await patch("convert")).status,200);
  assert.deepEqual(state.orders.map(o=>o.number.slice(-6)),["000001","000002","000003"]);
  assert.ok(state.orders.every(o=>/^KA-\d{4}-\d{6}$/.test(o.number)));
  assert.equal(state.sequence,4);
  assert.equal(transactionCount,3);
  assert.equal(state.booking.status,"KONVERTIERT");
});
test("missing settings blocks an order with 400 and rolls back a conversion",async()=>{
  reset();state.hasSettings=false;
  assert.equal((await records("POST","order",{customerId:customerFixture.id,vehicleId:vehicleFixture.id})).status,400);
  assert.equal((await patch("convert")).status,400);
  assert.equal(state.booking.status,"ANGEFRAGT");
  assert.equal(state.appointments.length,0);
  assert.equal(state.orders.length,0);
  assert.equal(state.sequence,1);
});
test("two simultaneous booking decisions have one success and one conflict, one appointment",async()=>{
  reset();
  const responses=await Promise.all([patch("confirm"),patch("convert")]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  assert.equal(state.appointments.length,1);
  assert.ok(state.orders.length<=1);
  assert.equal(state.appointments[0].startsAt.toISOString(),"2031-01-15T11:00:00.000Z");
  assert.equal((await patch("reject")).status,409);
});
test("failed conversion rolls back claimed request, new customer, vehicle, appointment and sequence",async()=>{
  reset();state.customers=[];state.vehicles=[];state.failOrder=true;
  assert.equal((await patch("convert")).status,503);
  assert.equal(state.booking.status,"ANGEFRAGT");
  assert.deepEqual([state.customers.length,state.vehicles.length,state.appointments.length,state.orders.length,state.sequence],[0,0,0,0,1]);
});
test("booking with mismatched owner or ambiguous contact is rejected without side effects",async()=>{
  reset();state.vehicles[0].customerId="someone-else";
  assert.equal((await patch("confirm")).status,409);
  assert.equal(state.booking.status,"ANGEFRAGT");assert.equal(state.appointments.length,0);
  reset();state.customers.push({id:"other",phone:requestFixture.phone,email:"other@example.invalid"});
  assert.equal((await patch("convert")).status,409);
  assert.equal(state.booking.status,"ANGEFRAGT");assert.equal(state.appointments.length,0);
});
test("PATCH validates role, request size, action and ID",async()=>{
  reset("MECHANIC");assert.equal((await patch("confirm")).status,403);
  role="ADMIN";const {PATCH}=await import("../app/api/booking/requests/route");
  assert.equal((await PATCH(request("PATCH","/api/booking/requests",{id:"x".repeat(5000),action:"confirm"}))).status,413);
  assert.equal((await patch("invalid")).status,400);
  assert.equal((await patch("confirm","missing")).status,404);
  assert.equal((await patch("reject")).status,200);
  assert.equal(state.booking.status,"ABGELEHNT");assert.equal(state.appointments.length,0);
});
test("Berlin booking conversion handles winter, summer, midnight, DST and invalid dates",()=>{
  assert.equal(berlinBookingDate("2031-01-15","12:00")?.toISOString(),"2031-01-15T11:00:00.000Z");
  assert.equal(berlinBookingDate("2031-07-15","12:00")?.toISOString(),"2031-07-15T10:00:00.000Z");
  assert.equal(berlinBookingDate("2031-07-15","00:30")?.toISOString(),"2031-07-14T22:30:00.000Z");
  assert.equal(storedBookingDate("2031-07-14T22:30:00Z","00:30")?.toISOString(),"2031-07-14T22:30:00.000Z");
  assert.equal(storedBookingDate("2031-07-15T00:30:00Z","00:30")?.toISOString(),"2031-07-14T22:30:00.000Z");
  assert.equal(berlinBookingDate("2026-03-29","02:30"),null);
  assert.equal(berlinBookingDate("2026-10-25","02:30"),null);
  assert.equal(berlinBookingDate("2031-02-30","12:00"),null);
});
test("public POST stores UTC instant for Germany and rejects nonexistent, invalid or past date",async()=>{
  reset();
  const {POST}=await import("../app/api/booking/request/route");
  const values={...requestFixture,preferredDate:"2031-07-15",preferredTime:"12:00",photos:[]};
  const post=(overrides:Record<string,string>)=>POST(request("POST","/api/booking/request",{...values,...overrides}));
  assert.equal((await post({})).status,200);
  assert.equal(state.publicRequests[0].preferredDate.toISOString(),"2031-07-15T10:00:00.000Z");
  for(const preferredDate of ["2031-02-30","2020-01-01"])assert.equal((await post({preferredDate})).status,400);
  assert.equal(state.publicRequests.length,1);
});


test("manual appointment POST and PUT interpret Berlin local time and preserve ISO instants",async()=>{
  reset();
  assert.equal((await records("POST","appointment",{customerId:customerFixture.id,vehicleId:vehicleFixture.id,startsAt:"2031-07-15T12:00",endsAt:"2031-07-15T13:00"})).status,200);
  assert.equal(state.appointments[0].startsAt.toISOString(),"2031-07-15T10:00:00.000Z");
  assert.equal((await records("PUT","appointment",{endsAt:"2031-07-15T14:00"})).status,200);
  assert.equal(state.appointments[0].startsAt.toISOString(),"2031-07-15T10:00:00.000Z");
  assert.equal(state.appointments[0].endsAt.toISOString(),"2031-07-15T12:00:00.000Z");
});
test("dashboard Berlin day bounds span 23/25 hours at DST change",()=>{
  const spring=berlinDayBounds(new Date("2026-03-29T12:00:00Z"));
  const autumn=berlinDayBounds(new Date("2026-10-25T12:00:00Z"));
  assert.equal((spring.end.getTime()-spring.start.getTime())/3600000,23);
  assert.equal((autumn.end.getTime()-autumn.start.getTime())/3600000,25);
});

test("every advertised workshop service is accepted and stored verbatim; unknown services are rejected",async()=>{
  reset();
  const {POST}=await import("../app/api/booking/request/route");
  const {workshopServices, normalizeBookingService, bookingServiceHref}=await import("../lib/booking-services");
  const values={...requestFixture,preferredDate:"2031-07-15",preferredTime:"12:00",photos:[]};
  const post=(serviceType:string)=>POST(request("POST","/api/booking/request",{...values,serviceType}));
  assert.equal(new Set(workshopServices).size,workshopServices.length);
  for(const service of workshopServices){
    assert.equal((await post(service)).status,200,service);
    assert.equal(state.publicRequests.at(-1).serviceType,service);
    assert.equal(new URL(bookingServiceHref(service),"http://localhost").searchParams.get("service"),service);
    assert.equal(normalizeBookingService(service),service);
  }
  for(const alias of ["Ölservice","Diagnose","Klimaanlage","TÜV Vorbereitung"])assert.equal((await post(alias)).status,200);
  assert.equal((await post("unknown-service")).status,400);
  assert.equal(state.publicRequests.length,workshopServices.length+4);
});
test("specific workshop service remains the appointment title and work order complaint",async()=>{
  reset();state.booking.serviceType="Steuerkettenwechsel";
  assert.equal((await patch("convert")).status,200);
  assert.equal(state.appointments[0].title,"Steuerkettenwechsel");
  assert.equal(state.orders[0].customerComplaint,"Steuerkettenwechsel - Test");
});


const photo="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDjaKKK6jlP/9k=";
test("multiple service selections and valid photos are persisted together without a schema migration",async()=>{
  reset();
  const {POST}=await import("../app/api/booking/request/route");
  const values={...requestFixture,preferredDate:"2031-07-15",preferredTime:"12:00",services:["Ölwechsel","Radlager","Fahrzeugpolitur"],photos:[photo]};
  assert.equal((await POST(request("POST","/api/booking/request",values))).status,200);
  const stored=state.publicRequests[0];
  assert.equal(stored.serviceType,"Ölwechsel · Radlager · Fahrzeugpolitur");
  assert.equal(JSON.parse(stored.photos).length,1);
  state.booking={...state.booking,...stored};
  assert.equal((await patch("convert")).status,200);
  assert.equal(state.appointments[0].title,stored.serviceType);
  assert.ok(state.orders[0].customerComplaint.startsWith(stored.serviceType));
  assert.equal(state.booking.photos,stored.photos);
});
test("public booking rejects invalid selection and unsafe or oversized photo payloads",async()=>{
  reset();
  const {POST}=await import("../app/api/booking/request/route");
  const values={...requestFixture,preferredDate:"2031-07-15",preferredTime:"12:00",services:["Bremsen"],photos:[]};
  const post=(overrides:Record<string,unknown>)=>POST(request("POST","/api/booking/request",{...values,...overrides}));
  for(const services of [[],["Unknown"],["Ölwechsel","Ölservice"],Array(9).fill("Bremsen"),"Bremsen"])assert.equal((await post({services})).status,400);
  for(const photos of ["https://example.invalid/a.jpg",["data:image/svg+xml;base64,YQ=="],["data:image/jpeg;base64,/9j/2Q=="],[photo,photo,photo,photo]])assert.equal((await post({photos})).status,400);
  assert.equal((await post({photos:["data:image/jpeg;base64,"+"a".repeat(300000)]})).status,413);
  assert.equal((await post({photos:["a".repeat(760000)]})).status,413);
  assert.equal(state.publicRequests.length,0);
});
test("JPEG validation strips APP and comment metadata, rejects oversized dimensions and trailing bytes",async()=>{
  const {cleanBookingPhoto}=await import("../lib/booking-photo-validation");
  const data=Buffer.from(photo.split(",")[1],"base64");
  const secret=Buffer.from("GPS TEST METADATA");
  const segment=Buffer.concat([Buffer.from([0xff,0xe1,0,secret.length+2]),secret]);
  const withMeta=Buffer.concat([data.subarray(0,2),segment,data.subarray(2)]);
  const clean=cleanBookingPhoto("data:image/jpeg;base64,"+withMeta.toString("base64"));
  assert.equal(Buffer.from(clean.split(",")[1],"base64").includes(secret),false);
  assert.equal(cleanBookingPhoto(clean),clean);
  const big=Buffer.from(data),sof=big.indexOf(Buffer.from([0xff,0xc0]));
  assert.ok(sof>=0);big.writeUInt16BE(2000,sof+5);
  assert.throws(()=>cleanBookingPhoto("data:image/jpeg;base64,"+big.toString("base64")));
  assert.throws(()=>cleanBookingPhoto("data:image/jpeg;base64,"+Buffer.concat([data,Buffer.from("html")]).toString("base64")));
});
test("customer photo archive is admin-only, returns private JPEG bytes and supports deletion",async()=>{
  reset();
  const {GET,DELETE}=await import("../app/api/booking/photos/route");
  const {cleanBookingPhoto}=await import("../lib/booking-photo-validation");
  state.booking.photos=JSON.stringify([cleanBookingPhoto(photo)]);
  const get=(query:string)=>GET(new Request("http://localhost/api/booking/photos"+query));
  const del=()=>DELETE(request("DELETE","/api/booking/photos",{id:"booking-1"}));
  authenticated=false;assert.equal((await get("?id=booking-1&index=0")).status,401);
  authenticated=true;role="MECHANIC";assert.equal((await get("")).status,403);assert.equal((await del()).status,403);
  role="RECEPTION";assert.equal((await get("?id=booking-1")).status,403);
  role="ADMIN";const list=await get("");const listBody=await list.json();assert.equal(listBody.requests.length,1);assert.equal(Object.hasOwn(listBody.requests[0],"photos"),false);
  assert.deepEqual(await (await get("?id=booking-1")).json(),{count:1});
  const image=await get("?id=booking-1&index=0");assert.equal(image.status,200);assert.equal(image.headers.get("content-type"),"image/jpeg");assert.equal(image.headers.get("cache-control"),"private, no-store");assert.equal(image.headers.get("x-content-type-options"),"nosniff");
  assert.equal((await get("?id=booking-1&index=1")).status,404);
  assert.equal((await del()).status,200);assert.equal(state.booking.photos,"[]");assert.equal((await get("?id=booking-1&index=0")).status,404);
});

test("quote requests save without an appointment and validate description and mode", async()=>{
  reset();
  const {POST}=await import("../app/api/booking/request/route");
  const values={...requestFixture,kind:"quote",preferredDate:"",preferredTime:"",services:["Ölwechsel","Radlager"],message:"Ölwechsel und Geräusch am Rad",photos:[photo]};
  const post=(overrides:Record<string,unknown>)=>POST(request("POST","/api/booking/request",{...values,...overrides}));
  assert.equal((await post({})).status,200);
  const stored=state.publicRequests[0];
  assert.equal(stored.status,"ANGEBOT_ANGEFRAGT");
  assert.equal(stored.preferredDate,null);
  assert.equal(stored.preferredTime,null);
  assert.equal(stored.serviceType,"Ölwechsel · Radlager");
  assert.equal(JSON.parse(stored.photos).length,1);
  assert.equal((await post({message:" "})).status,400);
  assert.equal((await post({kind:"other"})).status,400);
  assert.equal((await post({preferredDate:"2031-07-15",preferredTime:"12:00"})).status,400);
  assert.equal((await post({kind:"appointment"})).status,400);
  assert.equal(state.publicRequests.length,1);
});
test("quote admin transitions cannot create appointments or orders or modify appointment requests",async()=>{
  reset();state.booking.status="ANGEBOT_ANGEFRAGT";
  assert.equal((await patch("confirm")).status,409);
  assert.equal((await patch("convert")).status,409);
  assert.equal((await patch("reject")).status,409);
  role="MECHANIC";assert.equal((await patch("quote-done")).status,403);
  role="ADMIN";assert.equal((await patch("quote-done")).status,200);
  assert.equal(state.booking.status,"ANGEBOT_BEARBEITET");
  assert.equal((await patch("quote-reject")).status,409);
  assert.deepEqual([state.appointments.length,state.orders.length],[0,0]);
  reset();assert.equal((await patch("quote-done")).status,409);
  state.booking.status="ANGEBOT_ANGEFRAGT";assert.equal((await patch("quote-reject")).status,200);
  assert.equal(state.booking.status,"ANGEBOT_ABGELEHNT");
});
