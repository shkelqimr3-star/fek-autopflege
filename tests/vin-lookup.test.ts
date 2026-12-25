import test from "node:test";
import assert from "node:assert/strict";
import {normalizeVin,vinPattern,validVinPattern,parseVpicResponse} from "../lib/vin-lookup";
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
