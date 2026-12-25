import type {RegistrationFields} from "./vehicle-registration";

// Only a non-unique VIN pattern goes to the external provider. The serial
// number and check digit remain in the browser.
export function normalizeVin(raw:string):string{return raw.trim().toUpperCase().replace(/\s/g,"");}
export function vinPattern(raw:string):string|null{
 const vin=normalizeVin(raw);
 if(!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin))return null;
 return vin.slice(0,8)+"*"+vin.slice(9,11);
}
export function validVinPattern(value:unknown):value is string {
 return typeof value==="string"&&/^[A-HJ-NPR-Z0-9]{8}\*[A-HJ-NPR-Z0-9]{2}$/.test(value);
}
export type VinLookupResult={fields:RegistrationFields;modelYear?:string;limited:boolean;source:"NHTSA vPIC"};
function value(v:unknown,max=60):string|undefined {
 if(typeof v!=="string")return;
 const s=v.trim();
 if(!s||s.length>max||/^(?:not applicable|not available|unknown|n\/a|null|none|0)$/i.test(s)||/[<>\x00-\x1f]/.test(s))return;
 return s;
}
function wholeNumber(v:unknown,max:number):string|undefined {
 const s=value(v);if(!s||!/^\d+(?:\.0+)?$/.test(s))return;
 const n=Number(s);return Number.isSafeInteger(n)&&n>0&&n<=max?String(n):undefined;
}
const fuel:Record<string,string>={"gasoline":"Benzin","diesel":"Diesel","electric":"Elektro","compressed natural gas (cng)":"Erdgas","liquefied petroleum gas (propane or lpg)":"Flüssiggas","hydrogen":"Wasserstoff"};
export function parseVpicResponse(data:unknown):VinLookupResult{
 const empty:VinLookupResult={fields:{},limited:true,source:"NHTSA vPIC"};
 if(!data||typeof data!=="object")return empty;
 const rows=(data as {Results?:unknown}).Results;
 if(!Array.isArray(rows)||rows.length!==1||!rows[0]||typeof rows[0]!=="object")return empty;
 const row=rows[0] as Record<string,unknown>,fields:RegistrationFields={};
 // The partial-pattern response may contain warnings; never use SuggestedVIN
 // or fabricate a missing make/model from the pattern itself.
 const brand=value(row.Make),model=value(row.Model);
 if(brand)fields.brand=brand;
 if(brand&&model)fields.model=model;
 const year=wholeNumber(row.ModelYear,new Date().getFullYear()+2);
 const modelYear=year&&Number(year)>=1981?year:undefined;
 if(brand&&model){
  const primary=value(row.FuelTypePrimary),secondary=value(row.FuelTypeSecondary),electric=value(row.ElectrificationLevel);
  // A hybrid fuel combination must not be reduced to the primary fuel.
  if(primary&&!secondary&&!electric&&fuel[primary.toLowerCase()])fields.fuelType=fuel[primary.toLowerCase()];
  const cc=wholeNumber(row.DisplacementCC,30000),kw=wholeNumber(row.EngineKW,2500);
  if(cc)fields.displacementCc=cc;if(kw)fields.powerKw=kw;
 }
 return {fields,modelYear:brand&&model?modelYear:undefined,limited:!brand||!model,source:"NHTSA vPIC"};
}
