import test from "node:test";
import assert from "node:assert/strict";
import { availabilityDay, suggestedSlots, reminderTiming, calendarDate } from "../lib/availability";
import { berlinBookingDate } from "../lib/booking-time";
const now=new Date("2026-03-27T09:00:00Z");
test("availability rejects invalid, past and out-of-window dates",()=>{
  assert.equal(availabilityDay("2026-02-30",now),null);
  assert.equal(availabilityDay("2026-03-26",now),null);
  assert.equal(availabilityDay("2026-06-01",now),null);
  assert.ok(availabilityDay("2026-03-30",now));
});
test("Berlin DST and weekends",()=>{
  assert.equal(availabilityDay("2026-03-29",now)!.end.getTime()-availabilityDay("2026-03-29",now)!.start.getTime(),23*3600000);
  assert.deepEqual(suggestedSlots("2026-03-29",now,[],[],false),[]);
  assert.equal(suggestedSlots("2026-03-29",now,[],[],true).length,8);
});
test("blocks overlaps, pending requests and past times",()=>{
  const date="2026-03-27";
  const slots=suggestedSlots(date,now,[{startsAt:berlinBookingDate(date,"11:30")!,endsAt:berlinBookingDate(date,"13:00")!}],[{preferredDate:berlinBookingDate(date,"14:15"),preferredTime:"14:15"}],true);
  assert.deepEqual(slots,["13:00","16:00"]);
});
test("legacy pending UTC wall-time is interpreted in Berlin",()=>{
  const slots=suggestedSlots("2026-03-30",now,[],[{preferredDate:new Date("2026-03-30T12:00:00Z"),preferredTime:"12:00"}],false);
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
