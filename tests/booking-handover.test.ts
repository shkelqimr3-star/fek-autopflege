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

test("only admins may approve requests, save hours, or delete customers, vehicles or jobs",async()=>{
  try {
    for(role of ["","MECHANIC","RECEPTION"]) {
      const expected=role?403:401;
      assert.equal((await requests.PATCH(make({id:"other",action:"confirm"}))).status,expected);
      assert.equal((await settings.PUT(make({workshopHours:emptyHours()}))).status,expected);
      for(const kind of ["customer","vehicle","order"]) {
        const response=await records.DELETE(new Request("https://test.invalid/api/records?kind="+kind+"&id=synthetic",{method:"DELETE"}));
        assert.equal(response.status,expected);
      }
    }
  } finally {role="ADMIN";}
});
