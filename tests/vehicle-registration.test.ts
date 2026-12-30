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

import {parseRegistrationLayout,mergeRegistrationFields,type RegistrationWord} from "../lib/vehicle-registration";
test("reads separated registration cells independent of OCR line order",()=>{
 const w=(text:string,x:number,y:number,width=75):RegistrationWord=>({text,confidence:95,bbox:{x0:x,y0:y,x1:x+width,y1:y+18}});
 const words=[w("(2.1)",10,10,40),w("(2.2)",150,10,40),w("(D.1)",10,80,40),w("(D.3)",150,80,40),w("(C.1)",300,80,40),
 w("0603",10,35),w("BQY00000",150,35,100),w("VOLKSWAGEN",10,105,125),w("GOLF",150,105),w("MUSTERPERSON",300,105,140),
 w("(E)",10,150,25),w("WVWZZZ1KZ8W123456",10,175,250)];
 assert.deepEqual(parseRegistrationLayout(words),{hsn:"0603",tsn:"BQY00000",brand:"VOLKSWAGEN",model:"GOLF",vin:"WVWZZZ1KZ8W123456"});
});
test("omits disagreement rather than overwriting a field",()=>assert.deepEqual(mergeRegistrationFields({brand:"AUDI",hsn:"0603"},{brand:"VW",model:"GOLF"}),{hsn:"0603",model:"GOLF"}));
import {parseSelectedRegistrationField} from "../lib/vehicle-registration";
test("validates a user-selected single field without guessing",()=>{
 assert.deepEqual(parseSelectedRegistrationField("hsn","0603\n"),{hsn:"0603"});
 assert.deepEqual(parseSelectedRegistrationField("hsn","6O03"),{});
 assert.deepEqual(parseSelectedRegistrationField("vin","WVWZZZ1KZ8W123456"),{vin:"WVWZZZ1KZ8W123456"});
 assert.deepEqual(parseSelectedRegistrationField("vin","WVWZZZ1KZ8W12345"),{});
 assert.deepEqual(parseSelectedRegistrationField("hsn","0603\n1234"),{});
});

test("recognizes bracketed and split field codes without changing VIN characters",()=>{
  assert.deepEqual(parseRegistrationText("[D.1]AUDI\n(D,3)A3\n(2,1) 05 88\n[P.1]1984\n(B) 12. 03. 2006\n(E) WAUZZZ8PX6A03888I"),
    {brand:"AUDI",model:"A3",hsn:"0588",displacementCc:"1984",firstRegistration:"2006-03-12"});
  assert.deepEqual(parseSelectedRegistrationField("hsn","(2.1) 0603"),{hsn:"0603"});
  assert.deepEqual(parseRegistrationLayout(["D",".","1","AUDI"].map((text,i)=>({
    text,confidence:90,bbox:{x0:i*14,x1:i*14+12,y0:0,y1:16}
  }))),{brand:"AUDI"});
});
