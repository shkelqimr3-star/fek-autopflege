import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { berlinBookingDate } from "../lib/booking-time";
import { emptyHours } from "../lib/workshop-hours";

// Each test file has its own Node worker. Replace the storage boundary before
// loading the actual route handlers. No secrets or external database required.
function stub(name:string, exports:unknown) {
  const id = require.resolve(name);
  require.cache[id] = {id,filename:id,exports,loaded:true} as NodeModule;
}
process.env.FEK_AUTH_SECRET = randomUUID();
delete process.env.FEK_DATABASE_URL;
let role = "ADMIN";
const receipts = new Map<string,any>();
let existing: any = null;
let hours = "";
let writes = 0;
const db:any = {
  $queryRaw:async()=>[{count:1}],
  rateLimit:{deleteMany:async()=>{}}, authSession:{deleteMany:async()=>{}},
  companySettings:{findFirst:async()=>({openingHours:hours})},
  portalRequest:{
    findUnique:async({where}:any)=>receipts.get(where.id),
    create:async({data}:any)=>{
      if(receipts.has(data.id)) throw {code:"P2002"};
      receipts.set(data.id,data);
      return data;
    },
    updateMany:async()=>({count:1}),
    findUniqueOrThrow:async({where}:any)=>receipts.get(where.id)
  },
  customer:{findUnique:async()=>({id:"c"}),findMany:async()=>[{id:"c"}]},
  vehicle:{findUnique:async()=>({id:"v",customerId:"c"})},
  appointment:{
    findUnique:async({where}:any)=>existing?.id===where.id ? existing : null,
    findFirst:async({where}:any)=>existing && existing.id!==where.id?.not &&
      !where.status.notIn.includes(existing.status) && existing.startsAt<where.startsAt.lt &&
      existing.endsAt>where.endsAt.gt ? existing : null,
    create:async({data}:any)=>{writes++;existing=data;return data;},
    update:async({data}:any)=>{writes++;Object.assign(existing,data);}
  },
  $transaction:async(run:(tx:any)=>Promise<unknown>,options:any)=>{
    assert.equal(options.isolationLevel,"Serializable");
    return run(db);
  }
};
stub("../lib/db.ts",{getDb:()=>db});
stub("../lib/auth.ts",{COOKIE_NAME:"fixture", readSession:async()=>role?{role,id:"u"}:null});
stub("next/headers",{cookies:()=>({get:()=>null})});
const records = require("../app/api/records/route.ts");
const requests = require("../app/api/booking/requests/route.ts");
const booking = require("../app/api/booking/request/route.ts");
const settings = require("../app/api/settings/route.ts");
const make=(body:unknown,key?:string)=>new Request("https://test.invalid/api",{
  method:"POST",headers:{"Content-Type":"application/json",...(key?{"Idempotency-Key":key}:{})},body:JSON.stringify(body)
});
const date="2099-01-05";
const fixture={customerName:"Synthetic",phone:"0000000000",vehicleBrand:"QA",vehicleModel:"Car",licensePlate:"QA",services:["KFZ-Service"],preferredDate:date,preferredTime:"10:00",gdprConsent:true};

test("a lost response, simultaneous submissions and a later replay leave one pending request",async()=>{
  const key=randomUUID();
  const submit=()=>booking.POST(make(fixture,key));
  const results=await Promise.all([submit(),submit()]);
  const ids=await Promise.all(results.map(async r=>(await r.json()).id));
  assert.ok(ids[0]);assert.equal(ids[0],ids[1]);assert.equal(receipts.size,1);
  const original=receipts.get(ids[0]);
  assert.equal(original.status,"ANGEFRAGT");
  original.status="BESTAETIGT";
  assert.equal((await (await submit()).json()).id,ids[0]);
  assert.equal(original.status,"BESTAETIGT");
  assert.notEqual((await (await booking.POST(make({...fixture,preferredTime:"11:00"},key))).json()).id,ids[0]);
  assert.equal((await booking.POST(make(fixture,"bad"))).status,400);
});

test("approval, conversion, creation, and rescheduling recheck the same calendar",async()=>{
  const plan=emptyHours();plan.confirmed=true;
  plan.days=plan.days.map(()=>({from:"08:30",to:"16:30",breaks:[{from:"12:00",to:"12:45"}]}));
  hours=JSON.stringify(plan);
  const values={customerId:"c",vehicleId:"v",startsAt:date+"T10:00",endsAt:date+"T11:00"};
  const create=(start:string,end:string,key=randomUUID())=>records.POST(make({kind:"appointment",values:{...values,startsAt:date+"T"+start,endsAt:date+"T"+end}},key));
  const key=randomUUID();
  assert.equal((await create("10:00","11:00",key)).status,200);
  assert.equal((await create("10:00","11:00",key)).status,200);
  assert.equal(writes,1);
  assert.equal((await create("09:55","10:01")).status,409);
  receipts.set("other",{...fixture,preferredDate:berlinBookingDate(date,"10:00"),status:"ANGEFRAGT"});
  for(const action of ["confirm","convert"]) {
    assert.equal((await requests.PATCH(make({id:"other",action}))).status,409);
  }
  const edit=(values:object)=>records.PUT(make({kind:"appointment",id:existing.id,values}));
  assert.equal((await edit({startsAt:date+"T11:45",endsAt:date+"T12:15"})).status,409);
  assert.equal((await edit({startsAt:date+"T08:00"})).status,409);
  assert.equal((await edit({endsAt:date+"T10:30"})).status,200);
  assert.equal((await create("10:30","12:00")).status,200);
  hours=JSON.stringify({...plan,closedDates:[date]});
  assert.equal((await create("14:00","15:00")).status,409);
  assert.equal((await edit({status:"STORNIERT"})).status,200);
  assert.equal((await edit({status:"BESTAETIGT"})).status,409);
  hours="";
  assert.equal((await create("10:30","12:00")).status,200);
});

test("mechanics may confirm appointments only, while settings and deletions stay admin-only",async()=>{
  try {
    for(role of ["","MECHANIC","RECEPTION"]) {
      const expected=role?403:401;
      if(role!=="MECHANIC") assert.equal((await requests.PATCH(make({id:"other",action:"confirm"}))).status,expected);
      for(const action of ["reject","convert","quote-done","quote-reject"]) {
        assert.equal((await requests.PATCH(make({id:"other",action}))).status,expected);
      }
      assert.equal((await settings.PUT(make({workshopHours:emptyHours()}))).status,expected);
      for(const kind of ["customer","vehicle","order"]) {
        const response=await records.DELETE(new Request("https://test.invalid/api/records?kind="+kind+"&id=synthetic",{method:"DELETE"}));
        assert.equal(response.status,expected);
      }
    }
  } finally {role="ADMIN";}
});

test("closed dates, breaks and outside hours stop new requests but allow quotes and receipt replay",async()=>{
  const plan=emptyHours();
  plan.confirmed=true;
  const key=randomUUID();
  const request=()=>booking.POST(make(fixture,key));
  const saved=await (await request()).json();
  assert.ok(saved.id);
  try {
    hours=JSON.stringify(plan);
    assert.equal((await (await request()).json()).id,saved.id);
    assert.equal((await booking.POST(make(fixture,randomUUID()))).status,409);
    const quote={...fixture,kind:"quote",preferredDate:"",preferredTime:"",message:"Angebot"};
    assert.equal((await booking.POST(make(quote,randomUUID()))).status,200);
    plan.days=plan.days.map(()=>({from:"09:30",to:"16:00",breaks:[{from:"12:00",to:"13:00"}]}));
    hours=JSON.stringify(plan);
    for(const preferredTime of ["09:00","11:30","12:30","15:30"]) {
      assert.equal((await booking.POST(make({...fixture,preferredTime},randomUUID()))).status,409);
    }
    const zero=await (await booking.POST(make({...fixture,preferredTime:"13:00",mileage:"0"},randomUUID()))).json();
    assert.equal(receipts.get(zero.id).mileage,0);
    assert.equal(receipts.get(saved.id).mileage,null);
  } finally {hours="";}
});

test("expired requests cannot become appointments or jobs",async()=>{
  receipts.set("expired",{...fixture,preferredDate:berlinBookingDate("2020-01-02","10:00"),preferredTime:"10:00"});
  for(const action of ["confirm","convert"]) {
    const response=await requests.PATCH(make({id:"expired",action}));
    assert.equal(response.status,409);
    assert.match((await response.json()).error,/verstrichen/);
  }
});

test("mechanic confirmation preserves unknown values, rejects conflicting names and checks vehicle ownership",async()=>{
  const before={...db};
  const vehicles:any[]=[];
  let found:any[]=[];
  const id="no-plate";
  const request={...fixture,id,licensePlate:"",mileage:null,preferredDate:berlinBookingDate(date,"14:00"),preferredTime:"14:00"};
  receipts.set(id,request);
  db.$queryRaw=async()=>found;
  db.customer={create:async({data}:any)=>{found=[{...data,id:"c"}];return found[0];}};
  db.vehicle={
    findMany:async({where}:any)=>vehicles.filter(v=>v.customerId===where.customerId),
    create:async({data}:any)=>{vehicles.push({...data,id:"v"});return vehicles[0];}
  };
  const approve=(vehicleId?:string)=>requests.PATCH(make({id,action:"confirm",vehicleId}));
  const previous=existing;
  try {
    role="MECHANIC";
    existing=null;
    assert.equal((await approve()).status,200);
    assert.deepEqual([vehicles[0].year,vehicles[0].mileage,vehicles[0].tuvDate],[null,null,null]);
    existing=null;
    request.customerName="Another person";
    assert.equal((await approve()).status,409);
    request.customerName=fixture.customerName;
    const choice=await approve();
    assert.equal(choice.status,409);
    assert.equal((await choice.json()).vehicles[0].id,"v");
    assert.equal((await approve("wrong-owner")).status,409);
    assert.equal((await approve("v")).status,200);
    assert.equal(vehicles.length,1);
  } finally {Object.assign(db,before);existing=previous;role="ADMIN";}
});
