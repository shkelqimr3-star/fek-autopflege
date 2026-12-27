import test from "node:test";
import assert from "node:assert/strict";
import {catalogueQuery,fromWorkshop,matchesCatalogue,uniqueCatalogue,parseEeaCsv} from "../lib/vehicle-catalogue";
test("catalogue rejects empty and invalid queries",()=>{
 assert.throws(()=>catalogueQuery({}));assert.throws(()=>catalogueQuery({hsn:"0000"}));assert.throws(()=>catalogueQuery({hsn:"0588",tsn:"000"}));assert.throws(()=>catalogueQuery({tsn:"ABC"}));assert.throws(()=>catalogueQuery({prefix:"WAUZZZ8PX6A123456"}));
 assert.equal(catalogueQuery({hsn:"0588",tsn:"abc"}).tsn,"ABC");
});
test("workshop technical projection never copies individual values",()=>{
 const e=fromWorkshop({brand:"AUDI",model:"A3",hsn:"0588",tsn:"ABC01234",vin:"EXAMPLEPRIVATEVIN",customerId:"private",licensePlate:"PRIVATE",firstRegistration:"2020-01-01",powerKw:110,displacementCc:1984,year:2005,fuelType:"Benzin"})!;
 assert.deepEqual(e.fields,{brand:"AUDI",model:"A3",hsn:"0588",tsn:"ABC01234",powerKw:"110",displacementCc:"1984",fuelType:"Benzin"});
 assert.equal(e.source,"Werkstattbestand");assert.equal(e.referenceYear,"2005");
 assert.equal(matchesCatalogue(e,catalogueQuery({hsn:"0588",tsn:"ABC",powerKw:"110.0"})),true);
 assert.equal(matchesCatalogue(e,catalogueQuery({hsn:"0588",tsn:"ABD"})),false);
 assert.equal(fromWorkshop({brand:"TEST",model:"Fahrzeug"}),null);
});
test("import only technical EEA columns, deduplicates and never fabricates HSN or VIN",()=>{
 const csv='Mk;Cn;ep (KW);ec (cm3);Ft;year;VIN;T\nAUDI;"A3, test";110;1984;petrol;2024;PRIVATE;8Y\nAUDI;"A3, test";110;1984;petrol;2024;OTHER;8Y';
 const rows=parseEeaCsv(csv);assert.equal(rows.length,1);assert.deepEqual(rows[0].fields,{brand:"AUDI",model:"A3, test",powerKw:"110",displacementCc:"1984",fuelType:"Benzin",typeVariant:"8Y"});
 assert.equal(rows[0].source,"EEA");assert.equal(rows[0].referenceYear,"2024");assert.equal(matchesCatalogue(rows[0],catalogueQuery({brand:"audi",year:"2024"})),true);
 assert.equal(matchesCatalogue(rows[0],catalogueQuery({hsn:"0588"})),false);
 assert.equal(uniqueCatalogue([...rows,...rows]).length,1);
});
test("CSV import rejects unrelated or corrupted data",()=>{
 assert.throws(()=>parseEeaCsv("name,email\nAlice,a@example.com"));
 assert.throws(()=>parseEeaCsv('Mk,Cn,ep,Ft\nAUDI,"A3,110,petrol'));
 assert.throws(()=>parseEeaCsv("Mk,Cn,ep,Ft"));
});
