import test from "node:test";
import assert from "node:assert/strict";
import {demoData} from "../lib/demo-data";
import {expandWorkshop, type WorkshopRows} from "../lib/workshop-rows";
import {recordRetryId} from "../lib/record-retry";
import {randomUUID} from "node:crypto";

const fixture: WorkshopRows = {
  ...demoData(), format:"rows-v1",
  customers:[{id:"c",name:"Test",phone:"",whatsapp:"",gdprConsent:false}],
  vehicles:[{id:"v",customerId:"c",brand:"Audi",model:"A3",licensePlate:"XX",mileage:1,year:2006,fuelType:"Benzin",tuvDate:"2027-01-01"}],
  appointments:[{id:"a",customerId:"c",vehicleId:"v",startsAt:"2026-01-01",endsAt:"2026-01-02",title:"Test",status:"GEPLANT"}],
  todayAppointments:["a"], workOrders:[], invoices:[], inspections:[],
  reminders:[{id:"r",vehicleId:"v",type:"Test",dueAt:"2026-01-01",message:"test",done:false}]
};
test("workshop links preserve ownership, reminders and acyclic JSON export", () => {
  const d=expandWorkshop(fixture);
  assert.equal(d.todayAppointments[0],d.appointments[0]);
  assert.equal(d.vehicles[0].reminders?.[0].id,"r");
  assert.equal(d.customers[0].vehicles[0],d.appointments[0].vehicle);
  assert.equal(d.reminders[0].vehicle?.customer.name,"Test");
  assert.equal(expandWorkshop(d),d);
  assert.doesNotThrow(()=>JSON.stringify(d));
  assert.throws(()=>expandWorkshop({...fixture,customers:[]}));
  assert.throws(()=>expandWorkshop({...fixture,todayAppointments:["unknown"]}));
});
test("duplicate submission identity is scoped to the user, action, values and dialog",()=>{
  const secret=process.env.FEK_AUTH_SECRET;
  try {
    process.env.FEK_AUTH_SECRET=randomUUID();
    const key=randomUUID();
    const id=recordRetryId("one","customer",key,{name:"Test",phone:"123"});
    assert.equal(id,recordRetryId("one","customer",key,{phone:"123",name:"Test"}));
    assert.notEqual(id,recordRetryId("two","customer",key,{phone:"123",name:"Test"}));
    assert.notEqual(id,recordRetryId("one","staff",key,{phone:"123",name:"Test"}));
    assert.notEqual(id,recordRetryId("one","customer",key,{phone:"456",name:"Test"}));
    assert.notEqual(id,recordRetryId("one","customer",randomUUID(),{phone:"123",name:"Test"}));
    assert.throws(()=>recordRetryId("one","customer","",{}));
  } finally {
    if(secret===undefined)delete process.env.FEK_AUTH_SECRET;
    else process.env.FEK_AUTH_SECRET=secret;
  }
});
