import test from "node:test";
import assert from "node:assert/strict";
import {normalizeVin,vinPattern,validVinPattern,vinPrefix,validVinPrefix,validFullVin,vinLookupRequest,resolveVinLookupRequest,filterVinCandidates,parseVpicResponse,parseAutoRefResponse} from "../lib/vin-lookup";
test("NHTSA pattern excludes serial number and check digit",()=>{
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

test("masked AutoRef option uses only the 11-character prefix",()=>{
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

test("full VIN is sent only to AutoRef on the full search path",()=>{
 const vin="WVWZZZ1KZ8W123456";
 const full=vinLookupRequest(vin,true);
 const masked=vinLookupRequest(vin,false);
 assert.deepEqual(full,{fullVin:vin});
 assert.deepEqual(masked,{prefix:"WVWZZZ1KZ8W"});
 assert.deepEqual(resolveVinLookupRequest(full!),{autoRefVin:vin,pattern:"WVWZZZ1K*8W"});
 assert.deepEqual(resolveVinLookupRequest(masked!),{autoRefVin:"WVWZZZ1KZ8W",pattern:"WVWZZZ1K*8W"});
 assert.deepEqual(resolveVinLookupRequest({pattern:"WVWZZZ1K*8W"}),{autoRefVin:null,pattern:"WVWZZZ1K*8W"});
 assert.equal(validFullVin("WVWZZZ1KZ8W12345I"),false);
 assert.equal(vinLookupRequest("WVWZZZ1KZ8W",true),null);
 assert.equal(resolveVinLookupRequest({fullVin:"invalid",prefix:"WVWZZZ1KZ8W"}),null);
 assert.equal(resolveVinLookupRequest({prefix:vin}),null);
});

test("AutoRef modern response: resolved model works even when legacy MODEL is null",()=>{
 // Representative response shape observed in the provider's Swagger test; no unique VIN.
 const row={BRAND:"AUDI",BRAND_MODEL:"AUDI A3 2.0TFSI",MODEL_FULL:"A3 2.0TFSI",MODEL_RESOLVED:"A3",MODEL_LINE:"A3",MOTORIZATION:"2.0TFSI",MODEL_COC:null,VARIANT:null,VERSION:null,MODEL:null,MODEL2:null,MODEL3:null,POWER_KW:147};
 const one=parseAutoRefResponse([row]);
 assert.deepEqual(one.fields,{brand:"AUDI",model:"A3",powerKw:"147"});
 assert.equal(one.source,"AutoRef");
 const alternatives=parseAutoRefResponse([row,{...row,MODEL_FULL:"A3 2.0FSI",MOTORIZATION:"2.0FSI",POWER_KW:110}]);
 assert.deepEqual(alternatives.fields,{brand:"AUDI",model:"A3"});
 assert.equal(alternatives.candidates?.length,2);
 assert.match(alternatives.candidates![0].label,/2\.0TFSI.*147 kW/);
 assert.match(alternatives.candidates![1].label,/2\.0FSI.*110 kW/);
 assert.equal(alternatives.candidates![1].fields.powerKw,"110");
 assert.equal(parseAutoRefResponse([{BRAND:"AUDI",MODEL_LINE:"A3",MODEL:null}]).fields.model,"A3");
});
test("unreadable rows do not discard usable candidates or create false certainty",()=>{
 const r=parseAutoRefResponse([{BRAND:"AUDI",MODEL:null,MODEL_RESOLVED:"A3",POWER_KW:110},{BRAND:"AUDI",MODEL:null}]);
 assert.deepEqual(r.fields,{});
 assert.equal(r.limited,true);
 assert.equal(r.candidates?.length,1);
 assert.equal(r.candidates?.[0].fields.powerKw,"110");
 assert.ok(r.notice);
});

test("variant filters combine year tolerance, exact power, fuel, and preserve original indices",()=>{
 const r=parseAutoRefResponse([
  {BRAND:"AUDI",MODEL:"A3",POWER_KW:147,FUEL:"Benzin",DATE_FIRST_CIRCULATION:2005},
  {BRAND:"AUDI",MODEL:"A3",POWER_KW:110,FUEL:"Benzin",DATE_FIRST_CIRCULATION:2004},
  {BRAND:"AUDI",MODEL:"A3",POWER_KW:110,FUEL:"Diesel",DATE_FIRST_CIRCULATION:2005},
  {BRAND:"AUDI",MODEL:"A3",POWER_KW:110,FUEL:"Benzin",DATE_FIRST_CIRCULATION:2008},
  {BRAND:"AUDI",MODEL:"A3",POWER_KW:110,FUEL:"Benzin"},
 ]);
 const variants=r.candidates!;
 assert.equal(filterVinCandidates(variants,{year:"",powerKw:"",fuelType:""}).length,5);
 assert.deepEqual(filterVinCandidates(variants,{year:"2005",powerKw:"110",fuelType:"Benzin"}).map(c=>c.index),[1]);
 assert.deepEqual(filterVinCandidates(variants,{year:"20",powerKw:"110",fuelType:"Benzin"}).map(c=>c.index),[1,3,4]);
 assert.equal(filterVinCandidates(variants,{year:"2020",powerKw:"",fuelType:""}).length,0);
 assert.deepEqual(r.fields,{brand:"AUDI",model:"A3"});
});
test("all returned variants remain available for local filtering beyond the previous 30 item cap",()=>{
 const rows=Array.from({length:40},(_,i)=>({BRAND:"TEST",MODEL:"MODEL",POWER_KW:80+i,FUEL:"Benzin",DATE_FIRST_CIRCULATION:2005}));
 const r=parseAutoRefResponse(rows);
 assert.equal(r.candidates?.length,40);
 assert.equal(filterVinCandidates(r.candidates!,{year:"2005",powerKw:"119",fuelType:"Benzin"})[0].index,39);
});
