import test from "node:test";
import assert from "node:assert/strict";
import { availabilityDay, suggestedSlots, reminderTiming, calendarDate } from "../lib/availability";
import { berlinBookingDate } from "../lib/booking-time";
import { emptyHours, readHours, validateHours, type Period } from "../lib/workshop-hours";

function hours(from="09:00",to="17:00",breaks:Period[]=[]) {
  return validateHours({...emptyHours(),confirmed:true,days:Array.from({length:7},()=>({from,to,breaks}))});
}
const now=new Date("2026-03-27T09:00:00Z");
test("availability rejects invalid, past and out-of-window dates",()=>{
  assert.equal(availabilityDay("2026-02-30",now),null);
  assert.equal(availabilityDay("2026-03-26",now),null);
  assert.equal(availabilityDay("2026-06-01",now),null);
  assert.ok(availabilityDay("2026-03-30",now));
});
test("Berlin DST and weekends",()=>{
  assert.equal(availabilityDay("2026-03-29",now)!.end.getTime()-availabilityDay("2026-03-29",now)!.start.getTime(),23*3600000);
  assert.deepEqual(suggestedSlots("2026-03-29",now,[],[],emptyHours()),[]);
  assert.equal(suggestedSlots("2026-03-29",now,[],[],hours()).length,8);
});
test("blocks overlaps, pending requests and past times",()=>{
  const date="2026-03-27";
  const slots=suggestedSlots(date,now,[{startsAt:berlinBookingDate(date,"11:30")!,endsAt:berlinBookingDate(date,"13:00")!}],[{preferredDate:berlinBookingDate(date,"14:15"),preferredTime:"14:15"}],hours());
  assert.deepEqual(slots,["13:00","16:00"]);
});
test("legacy pending UTC wall-time is interpreted in Berlin",()=>{
  const slots=suggestedSlots("2026-03-30",now,[],[{preferredDate:new Date("2026-03-30T12:00:00Z"),preferredTime:"12:00"}],hours());
  assert.ok(!slots.includes("12:00"));assert.ok(slots.includes("13:00"));
});
test("reminders use Berlin dates and include next 30 days",()=>{
  const current=new Date("2026-03-29T22:30:00Z");
  assert.equal(calendarDate(current),"2026-03-30");
  assert.equal(reminderTiming("2026-03-29T21:59:00Z",current),"overdue");
  assert.equal(reminderTiming("2026-03-30T00:00:00Z",current),"upcoming");
  assert.equal(reminderTiming("2026-04-29T21:59:00Z",current),"upcoming");
  assert.equal(reminderTiming("2026-04-29T22:00:00Z",current),"later");
});
test("no defaults for legacy, malformed, missing or unconfirmed hours",()=>{
  for (const raw of [null, "", "09:00-17:00", "{}", JSON.stringify({...hours(),confirmed:false}), JSON.stringify({...hours(),confirmed:"true"})]) {
    assert.deepEqual(suggestedSlots("2026-03-30",now,[],[],readHours(raw)),[]);
  }
});
test("Saturday and Sunday independent of weekdays and exceptional closures",()=>{
  const plan=emptyHours();
  plan.confirmed=true;
  plan.days[5]={from:"08:15",to:"10:30",breaks:[]};
  const get=(date:string)=>suggestedSlots(date,now,[],[],readHours(JSON.stringify(plan)));
  assert.deepEqual(get("2026-03-28"),["08:15","09:15"]);
  assert.deepEqual(get("2026-03-29"),[]);
  assert.deepEqual(get("2026-03-30"),[]);
  plan.days[6]={from:"15:30",to:"16:30",breaks:[]};
  plan.closedDates=["2026-03-28"];
  assert.deepEqual(get("2026-03-28"),[]);
  assert.deepEqual(get("2026-04-04"),["08:15","09:15"]);
  assert.deepEqual(get("2026-03-29"),["15:30"]);
});
test("multiple breaks reset the grid and incomplete hours are excluded",()=>{
  const p=hours("07:15","16:00",[{from:"13:00",to:"14:30"},{from:"09:45",to:"10:15"}]);
  assert.deepEqual(suggestedSlots("2026-03-30",now,[],[],p),["07:15","08:15","10:15","11:15","14:30"]);
  assert.deepEqual(suggestedSlots("2026-03-30",now,[],[],hours("10:00","10:59")),[]);
});
test("invalid dates, reversed hours and overlapping or outside breaks fail closed",()=>{
  assert.throws(()=>hours("09:00","09:00"));
  assert.throws(()=>hours("24:00","01:00"));
  assert.throws(()=>hours("09:00","16:00",[{from:"08:00",to:"10:00"}]));
  assert.throws(()=>hours("09:00","16:00",[{from:"13:00",to:"15:00"},{from:"14:45",to:"15:30"}]));
  assert.throws(()=>validateHours({...hours(),closedDates:["2026-02-29"]}));
  assert.throws(()=>validateHours({...hours(),days:[]}));
});
test("previous-day pending requests and exact-touch appointment boundaries",()=>{
  const date="2026-03-30";
  const result=suggestedSlots(date,now,[{startsAt:berlinBookingDate(date,"02:00")!,endsAt:berlinBookingDate(date,"03:00")!}],
    [{preferredDate:berlinBookingDate("2026-03-29","23:45"),preferredTime:"23:45"}],hours("00:00","04:00"));
  assert.deepEqual(result,["01:00","03:00"]);
});
test("no suggestions crossing missing or ambiguous Berlin hours",()=>{
  for(const date of ["2026-03-29","2026-10-25"]){
    assert.deepEqual(suggestedSlots(date,new Date(Date.parse(date)-86400000),[],[],hours("00:00","05:00")),["00:00","03:00","04:00"]);
  }
});
