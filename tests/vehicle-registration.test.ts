import test from "node:test";
import assert from "node:assert/strict";
import {parseRegistrationText, registrationDbFields} from "../lib/vehicle-registration";
test("reads explicitly labelled German registration fields",()=>{
 const r=parseRegistrationText("A WN-AB 123\nB 12.06.2018\n2.1 0603 2.2 BQY00000\nD.1 VOLKSWAGEN\nD.2 1K\nD.3 GOLF\nE WVWZZZ1KZ8W123456\nP.1 1598 P.2 77/5000\nP.3 BENZIN");
 assert.equal(r.brand,"VOLKSWAGEN");assert.equal(r.model,"GOLF");assert.equal(r.firstRegistration,"2018-06-12");assert.equal(r.hsn,"0603");assert.equal(r.tsn,"BQY00000");assert.equal(r.vin,"WVWZZZ1KZ8W123456");assert.equal(r.powerKw,"77");assert.equal(r.displacementCc,"1598");assert.equal(r.licensePlate,"WN-AB 123");assert.equal(r.fuelType,"BENZIN");assert.equal(r.typeVariant,"1K");assert.ok(!("year" in r));
});
test("rejects ambiguous and invalid candidates; does not parse personal identity fields",()=>{
 const r=parseRegistrationText("D.1 AUDI\nD.1 VW\n2.1 6O03\nB 31.02.2020\nC.1 Max Mustermann\nE WAUZZZ8PX6A03888I\nP.2 -20");
 assert.equal(r.brand,undefined);assert.equal(r.hsn,undefined);assert.equal(r.firstRegistration,undefined);assert.equal(r.vin,undefined);assert.equal(r.powerKw,undefined);assert.ok(!("name" in r));
});
test("validates optional fields and retains leading zeroes",()=>{
 const d=registrationDbFields({hsn:"0603",tsn:"bqy00000",powerKw:"77",firstRegistration:"2018-06-12"});
 assert.equal(d.hsn,"0603");assert.equal(d.tsn,"BQY00000");assert.equal(d.powerKw,77);assert.equal((d.firstRegistration as Date).toISOString(),"2018-06-12T00:00:00.000Z");
 assert.deepEqual(registrationDbFields({hsn:"",tsn:"",powerKw:"",firstRegistration:""}),{hsn:null,tsn:null,powerKw:null,firstRegistration:null});
 assert.throws(()=>registrationDbFields({hsn:"6O03"}));assert.throws(()=>registrationDbFields({firstRegistration:"2018-02-31"}));assert.throws(()=>registrationDbFields({powerKw:"-1"}));
});
