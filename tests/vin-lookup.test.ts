import test from "node:test";
import assert from "node:assert/strict";
import {normalizeVin,vinPattern,validVinPattern,vinPrefix,validVinPrefix,parseVpicResponse,parseAutoRefResponse} from "../lib/vin-lookup";
test("never transmits the VIN serial number or check digit",()=>{
 const value="WVWZZZ1KZ8W123456";
 assert.equal(vinPattern(value),"WVWZZZ1K*8W");
 assert.equal(vinPattern("wvw zzz1kz8w123456"),"WVWZZZ1K*8W");
 assert.equal(vinPattern("WVWZZZ1KZ8W12345I"),null);
 assert.equal(vinPattern("WVWZZZ"),null);
 assert.equal(validVinPattern(value),false);
 assert.equal(validVinPattern("WVWZZZ1K*8W"),true);
 assert.equal(normalizeVin(" abc "), "ABC");
});
test("parses known fields without treating model year as manufacture year",()=>{
 const r=parseVpicResponse({Results:[{Make:"VOLKSWAGEN",Model:"Golf",ModelYear:"2018",FuelTypePrimary:"Gasoline",DisplacementCC:"1598.0",EngineKW:"77",SuggestedVIN:"ABC",Other:"unknown"}]});
 assert.deepEqual(r.fields,{brand:"VOLKSWAGEN",model:"Golf",fuelType:"Benzin",displacementCc:"1598",powerKw:"77"});
 assert.equal(r.modelYear,"2018");assert.equal(r.limited,false);
 assert.equal("year" in r.fields,false);assert.equal("hsn" in r.fields,false);
});
test("partial and ambiguous responses remain incomplete",()=>{
 assert.deepEqual(parseVpicResponse({Results:[{Make:"AUDI",Model:"",EngineKW:"120"}]}).fields,{brand:"AUDI"});
 assert.deepEqual(parseVpicResponse({Results:[{Make:"AUDI"},{Make:"BMW"}]}).fields,{});
 assert.deepEqual(parseVpicResponse({Results:[{Make:"not applicable",Model:"unknown",SuggestedVIN:"ABC"}]}).fields,{});
 assert.equal(parseVpicResponse({Results:[{Make:"TEST",Model:"MODEL",FuelTypePrimary:"Gasoline",FuelTypeSecondary:"Electric"}]}).fields.fuelType,undefined);
});

test("AutoRef uses only the 11-character prefix, never the serial",()=>{
 const value="WVWZZZ1KZ8W123456";
 assert.equal(vinPrefix(value),"WVWZZZ1KZ8W");
 assert.equal(vinPrefix("1234"),null);
 assert.equal(validVinPrefix(value),false);
 assert.equal(validVinPrefix("WVWZZZ1KZ8W"),true);
});
test("AutoRef accepts documented array and wrapped formats",()=>{
 const row={BRAND:"BMW",MODEL:"M235i",MODEL2:"xDrive",POWER_KW:225,FUEL:"Essence",DATE_FIRST_CIRCULATION:2020,VIN:"WBA11AL010"};
 for(const data of [[row],{success:true,data:[row]}]){
  const r=parseAutoRefResponse(data);
  assert.deepEqual(r.fields,{brand:"BMW",model:"M235i",powerKw:"225",fuelType:"Benzin"});
  assert.equal(r.referenceYear,"2020");assert.equal(r.source,"AutoRef");
  assert.equal("vin" in r.fields,false);assert.equal("firstRegistration" in r.fields,false);
 }
});
test("AutoRef ambiguous motors require selection, never guess HSN/TSN",()=>{
 const r=parseAutoRefResponse([{BRAND:"AUDI",MODEL:"A3",POWER_KW:85,FUEL:"Diesel"},{BRAND:"AUDI",MODEL:"A3",POWER_KW:110,FUEL:"Benzin"}]);
 assert.deepEqual(r.fields,{brand:"AUDI",model:"A3"});
 assert.equal(r.candidates?.length,2);assert.equal(r.candidates?.[1].fields.powerKw,"110");assert.equal(r.limited,true);
 assert.deepEqual(parseAutoRefResponse([{BRAND:"AUDI",MODEL:null}]).fields,{});
});
