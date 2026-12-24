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
const requestFixture={id:"booking-1",status:"ANGEFRAGT",customerName:"Test",phone:"0123456789",email:"test@example.invalid",vehicleBrand:"VW",vehicleModel:"Golf",licensePlate:"TEST-1",mileage:100,serviceType:"KFZ-Service",preferredDate:new Date("2031-01-15T12:00:00Z"),preferredTime:"12:00",gdprConsent:true,message:"Test"};
const customerFixture={id:"customer-1",phone:requestFixture.phone,email:requestFixture.email};
const vehicleFixture={id:"vehicle-1",customerId:customerFixture.id,licensePlate:requestFixture.licensePlate};
function initialState(){
  return {booking:{...requestFixture},customers:[{...customerFixture}],vehicles:[{...vehicleFixture}],appointments:[] as any[],orders:[] as any[],parts:[{id:"part-1",quantity:5,purchasePrice:10,sellingPrice:20}],sequence:1,hasSettings:true,failOrder:false,publicRequests:[] as any[]};
}
let state=initialState();
let transactionCount=0;
function reset(nextRole:Role="ADMIN"){state=initialState();role=nextRole;transactionCount=0;}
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
      assert.equal(where.status,"ANGEFRAGT");
      if(state.booking.id!==where.id||state.booking.status!==where.status)return {count:0};
      state.booking.status=data.status;return {count:1};
    },
    findUnique:async({where}:any)=>state.booking.id===where.id?state.booking:null,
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
mock.module(require.resolve("next/headers"),{namedExports:{cookies:()=>({get:()=>({value:token})})}});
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
  const values={...requestFixture,preferredDate:"2031-07-15",preferredTime:"12:00"};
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
  const values={...requestFixture,preferredDate:"2031-07-15",preferredTime:"12:00"};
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
