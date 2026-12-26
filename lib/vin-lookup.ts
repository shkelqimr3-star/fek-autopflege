import type {RegistrationFields} from "./vehicle-registration";

// NHTSA receives only a masked VIN. AutoRef may receive the full VIN on explicit user action.
export function normalizeVin(raw:string):string{return raw.trim().toUpperCase().replace(/\s/g,"");}
export function vinPattern(raw:string):string|null{
 const vin=normalizeVin(raw);
 if(!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin))return null;
 return vin.slice(0,8)+"*"+vin.slice(9,11);
}
export function validVinPattern(value:unknown):value is string {
 return typeof value==="string"&&/^[A-HJ-NPR-Z0-9]{8}\*[A-HJ-NPR-Z0-9]{2}$/.test(value);
}
export function vinPrefix(raw:string):string|null {
 const vin=normalizeVin(raw);return vinPattern(vin)?vin.slice(0,11):null;
}
export function validVinPrefix(value:unknown):value is string {
 return typeof value==="string"&&/^[A-HJ-NPR-Z0-9]{11}$/.test(value);
}
export function validFullVin(value:unknown):value is string {
 return typeof value==="string"&&/^[A-HJ-NPR-Z0-9]{17}$/.test(value);
}
export function vinLookupRequest(raw:string,full:boolean):{fullVin:string}|{prefix:string}|null {
 const vin=normalizeVin(raw);
 if(!validFullVin(vin))return null;
 return full?{fullVin:vin}:{prefix:vin.slice(0,11)};
}
export function resolveVinLookupRequest(body:{fullVin?:unknown;prefix?:unknown;pattern?:unknown}):{autoRefVin:string|null;pattern:string}|null{
 if(body.fullVin!==undefined){
  if(!validFullVin(body.fullVin))return null;
  const pattern=vinPattern(body.fullVin);
  return pattern?{autoRefVin:body.fullVin,pattern}:null;
 }
 if(body.prefix!==undefined){
  if(!validVinPrefix(body.prefix))return null;
  return {autoRefVin:body.prefix,pattern:body.prefix.slice(0,8)+"*"+body.prefix.slice(9)};
 }
 return validVinPattern(body.pattern)?{autoRefVin:null,pattern:body.pattern}:null;
}
export type VinCandidate={label:string;fields:RegistrationFields;referenceYear?:string};
export type VinCandidateFilters={year:string;powerKw:string;fuelType:string};
export function filterVinCandidates(candidates:VinCandidate[],filters:VinCandidateFilters){
 const year=/^\d{4}$/.test(filters.year)?Number(filters.year):null;
 // A catalogue reference year is not the individual registration date.
 // Keep a ±1 year comparison window; unknown values cannot prove a match.
 return candidates.map((candidate,index)=>({candidate,index})).filter(({candidate})=>
  (year===null||(!!candidate.referenceYear&&Math.abs(Number(candidate.referenceYear)-year)<=1))&&
  (!filters.powerKw||candidate.fields.powerKw===filters.powerKw)&&
  (!filters.fuelType||candidate.fields.fuelType===filters.fuelType)
 );
}
export type VinLookupResult={fields:RegistrationFields;modelYear?:string;limited:boolean;source:"NHTSA vPIC"|"AutoRef";candidates?:VinCandidate[];referenceYear?:string;notice?:string};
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

const autorefFuel:Record<string,string>={...fuel,benzin:"Benzin",essence:"Benzin",gasoline:"Benzin",petrol:"Benzin",diesel:"Diesel",elektro:"Elektro",electricity:"Elektro",électrique:"Elektro",hybrid:"Hybrid",hybride:"Hybrid",wasserstoff:"Wasserstoff",erdgas:"Erdgas",flüssiggas:"Flüssiggas"};
function autoNumber(v:unknown,max:number):string|undefined {
 return typeof v==="number"?wholeNumber(String(v),max):wholeNumber(v,max);
}
export function parseAutoRefResponse(data:unknown):VinLookupResult{
 const empty:VinLookupResult={fields:{},limited:true,source:"AutoRef"};
 const rows=Array.isArray(data)?data:data&&typeof data==="object"&&(data as {success?:unknown}).success===true?(data as {data?:unknown}).data:undefined;
 if(!Array.isArray(rows)||!rows.length||rows.length>500)return empty;
 const candidates:VinCandidate[]=[];
 let incompleteRows=0;
 for(const raw of rows){
  if(!raw||typeof raw!=="object"){incompleteRows++;continue;}
  const r=raw as Record<string,unknown>,fields:RegistrationFields={};
  // Current AutoRef records can have MODEL=null and a valid MODEL_RESOLVED/MODEL_LINE.
  const brand=value(r.BRAND),model=value(r.MODEL_RESOLVED)??value(r.MODEL)??value(r.MODEL_LINE)??value(r.MODEL_FULL);
  if(!brand||!model){incompleteRows++;continue;}
  fields.brand=brand;fields.model=model;
  const kw=autoNumber(r.POWER_KW,2500);if(kw)fields.powerKw=kw;
  const f=value(r.FUEL);if(f&&autorefFuel[f.toLowerCase()])fields.fuelType=autorefFuel[f.toLowerCase()];
  const year=autoNumber(r.DATE_FIRST_CIRCULATION,new Date().getFullYear()+2),referenceYear=year&&Number(year)>=1981?year:undefined;
  const motor=value(r.MOTORIZATION),modelFull=value(r.MODEL_FULL);
  const description=[brand,model,motor??(modelFull&&modelFull.toLowerCase()!==model.toLowerCase()?modelFull:undefined),value(r.MODEL2),value(r.MODEL3)].filter(Boolean).join(" ");
  const label=[description,kw?kw+" kW":undefined,fields.fuelType,referenceYear].filter(Boolean).join(" · ");
  if(!candidates.some(c=>JSON.stringify(c.fields)===JSON.stringify(fields)&&c.referenceYear===referenceYear&&c.label===label))candidates.push({label,fields,referenceYear});
 }
 if(!candidates.length)return empty;
 // Unreadable rows may conceal other configurations; do not infer common fields from a subset.
 if(incompleteRows)return {fields:{},limited:true,source:"AutoRef",candidates,notice:"Einige Varianten konnten nicht gelesen werden. Bitte eine passende Variante anhand des Fahrzeugscheins prüfen."};
 if(candidates.length===1)return {fields:candidates[0].fields,referenceYear:candidates[0].referenceYear,limited:false,source:"AutoRef"};
 // Multiple configurations are not an exact VIN match. Only apply shared
 // values until the mechanic explicitly picks a verified configuration.
 const fields:RegistrationFields={};
 for(const key of ["brand","model","powerKw","fuelType"] as const){
  const first=candidates[0].fields[key];if(first&&candidates.every(c=>c.fields[key]===first))fields[key]=first;
 }
 return {fields,limited:true,source:"AutoRef",candidates};
}
