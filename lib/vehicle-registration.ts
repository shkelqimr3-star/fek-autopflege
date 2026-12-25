// German Zulassungsbescheinigung Teil I: explicit labelled fields only.
// Never infer a manufacture year from field B (first registration).
export const registrationLabels={
  brand:"Marke (D.1)",model:"Modell (D.3)",licensePlate:"Kennzeichen (A)",vin:"FIN / VIN (E)",
  hsn:"HSN (2.1)",tsn:"TSN / Code (2.2)",typeVariant:"Typ / Variante (D.2)",
  firstRegistration:"Erstzulassung (B)",fuelType:"Kraftstoff (P.3)",powerKw:"Leistung kW (P.2)",displacementCc:"Hubraum cm³ (P.1)"
} as const;
export type RegistrationKey=keyof typeof registrationLabels;
export type RegistrationFields=Partial<Record<RegistrationKey,string>>;
const codePattern=/(?:^|[\s(])(?:D\s*[-.]?\s*[123]|P\s*[-.]?\s*[1234]|2\s*[.]\s*[12]|[A-BE])(?=\s|[:)]|$)/gi;
const codes:Record<RegistrationKey,string>={brand:"D.1",model:"D.3",licensePlate:"A",vin:"E",hsn:"2.1",tsn:"2.2",typeVariant:"D.2",firstRegistration:"B",fuelType:"P.3",powerKw:"P.2",displacementCc:"P.1"};
export function validCalendarDate(value:string):boolean{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const d=new Date(value+"T00:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value&&value>="1886-01-01"&&value<=new Date().toISOString().slice(0,10);
}
function dateFromGerman(value:string):string|undefined {
 const m=value.match(/^\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?!\d)/);
 if(!m)return;
 const date=m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
 return validCalendarDate(date)?date:undefined;
}
function clean(value:string){return value.replace(/^\s*[:=)]+\s*/,"").trim();}
function candidate(key:RegistrationKey,raw:string):string|undefined {
  const v=clean(raw);
  if(!v||v.length>120)return;
  switch(key){
  case "vin": {const compact=v.replace(/\s/g,"").toUpperCase();return /^[A-HJ-NPR-Z0-9]{17}$/.test(compact)?compact:undefined;}
  case "hsn":return /^\d{4}$/.test(v)?v:undefined;
  case "tsn":{const t=v.replace(/\s/g,"").toUpperCase();return /^[A-Z0-9]{3,8}$/.test(t)?t:undefined;}
  case "firstRegistration":return dateFromGerman(v);
  case "powerKw":
  case "displacementCc":{const m=v.match(/^\d{1,5}(?=\s|\/|$)/);if(!m)return;const n=Number(m[0]);return n>0&&n<=(key==="powerKw"?2500:30000)?String(n):undefined;}
  case "licensePlate":{const plate=v.toUpperCase().replace(/\s+/g," ").replace(/\s*-\s*/g,"-");return /^[A-ZÄÖÜ]{1,3}[- ]+[A-Z]{1,2}[- ]*\d{1,4}[EH]?$/.test(plate)?plate:undefined;}
  case "fuelType":return /^(BENZIN|DIESEL|ELEKTRO|HYBRID|FLÜSSIGGAS|ERDGAS|WASSERSTOFF|OTTO|GAS|STROM|LPG|CNG)(?:[\s,/+-].*)?$/i.test(v)?v:undefined;
  case "brand":
  case "model":return /[A-Za-zÄÖÜäöü]/.test(v)&&v.length<=60&&!/^(Marke|Handelsbezeichnung|Hersteller|Typ|Fahrzeug|Datum|Zulassung|Kraftstoff|Leistung|Kennzeichen|Hubraum)\b/i.test(v)?v:undefined;
  case "typeVariant":return /^[A-Z0-9][A-Z0-9 /._-]{0,59}$/i.test(v)&&!/^(Typ|Variante|Version)\b/i.test(v)?v:undefined;
  }
}
function normalizeCode(raw:string){return raw.replace(/[^A-Z0-9]/gi,"").toUpperCase();}
export function parseRegistrationText(text:string):RegistrationFields {
  const lines=text.replace(/\r/g,"").split("\n").map(line=>line.trim()).filter(Boolean);
  const fields:RegistrationFields={};
  const conflicts=new Set<RegistrationKey>();
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    const markers=Array.from(line.matchAll(new RegExp(codePattern.source,"gi")));
    for(let j=0;j<markers.length;j++){
      const m=markers[j],code=normalizeCode(m[0]),key=(Object.keys(codes) as RegistrationKey[]).find(k=>normalizeCode(codes[k])===code);
      if(!key||conflicts.has(key))continue;
      const start=m.index!+m[0].length,end=markers[j+1]?.index??line.length;
      let raw=line.slice(start,end).trim();
      if(!raw&&j===markers.length-1&&lines[i+1]&&!new RegExp(codePattern.source,"i").test(lines[i+1]))raw=lines[i+1];
      const value=candidate(key,raw);
      if(value&&fields[key]!==undefined&&fields[key]!==value){delete fields[key];conflicts.add(key);}
      else if(value)fields[key]=value;
    }
  }
  // An unambiguously unique 17-character VIN is safe to propose, not to auto-save.
  if(!fields.vin&&!conflicts.has("vin")){
    const matches=Array.from(new Set(Array.from(text.toUpperCase().matchAll(/(?:^|[^A-Z0-9])([A-HJ-NPR-Z0-9]{17})(?![A-Z0-9])/g)).map(m=>m[1])));
    if(matches.length===1)fields.vin=matches[0];
  }
  return fields;
}
export function applyRegistrationToForm(form:HTMLFormElement|null,fields:RegistrationFields){
  if(!form)return;
  for(const key of Object.keys(fields) as RegistrationKey[]){
    const input=form.elements.namedItem(key);
    if(input instanceof HTMLInputElement&&fields[key])input.value=fields[key]!;
  }
}
export function registrationDbFields(values:Record<string,string>) {
  const result:Record<string,string|number|Date|null>={};
  for(const key of ["hsn","tsn","typeVariant","firstRegistration","powerKw","displacementCc"] as const){
    if(values[key]===undefined)continue;
    const value=String(values[key]??"").trim();
    if(!value){result[key]=null;continue;}
    if(key==="firstRegistration"){if(!validCalendarDate(value))throw new Error("Erstzulassung ist ungültig.");result[key]=new Date(value+"T00:00:00Z");continue;}
    if(key==="hsn"&&!/^\d{4}$/.test(value))throw new Error("HSN muss aus vier Ziffern bestehen.");
    if(key==="tsn"&&!/^[A-Z0-9]{3,8}$/i.test(value))throw new Error("TSN / Code muss 3–8 Zeichen enthalten.");
    if(key==="typeVariant"&&value.length>60)throw new Error("Typ / Variante ist zu lang.");
    if(key==="powerKw"||key==="displacementCc"){
      if(!/^\d{1,5}$/.test(value)||Number(value)<1||Number(value)>(key==="powerKw"?2500:30000))throw new Error(key==="powerKw"?"Leistung ist ungültig.":"Hubraum ist ungültig.");
      result[key]=Number(value);continue;
    }
    result[key]=key==="tsn"?value.toUpperCase():value;
  }
  return result;
}
