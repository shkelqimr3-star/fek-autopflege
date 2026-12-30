// German Zulassungsbescheinigung Teil I: explicit labelled fields only.
// Never infer a manufacture year from field B (first registration).
export const registrationLabels={
  brand:"Marke (D.1)",model:"Modell (D.3)",licensePlate:"Kennzeichen (A)",vin:"FIN / VIN (E)",
  hsn:"HSN (2.1)",tsn:"TSN / Code (2.2)",typeVariant:"Typ / Variante (D.2)",
  firstRegistration:"Erstzulassung (B)",fuelType:"Kraftstoff (P.3)",powerKw:"Leistung kW (P.2)",displacementCc:"Hubraum cm³ (P.1)"
} as const;
export type RegistrationKey=keyof typeof registrationLabels;
export type RegistrationFields=Partial<Record<RegistrationKey,string>>;
const codePattern=/(?:^|[\s(])(?:D\s*[-.]?\s*[123]|P\s*[-.]?\s*2(?:\s*[/]\s*P\s*[-.]?\s*4)?|P\s*[-.]?\s*[134]|C\s*[-.]?\s*\d(?:[.]\d)?|2\s*[.]\s*[12]|[A-BE])(?=\s|[:)]|$)/gi;
const codes:Record<RegistrationKey,string>={brand:"D.1",model:"D.3",licensePlate:"A",vin:"E",hsn:"2.1",tsn:"2.2",typeVariant:"D.2",firstRegistration:"B",fuelType:"P.3",powerKw:"P.2",displacementCc:"P.1"};
export function validCalendarDate(value:string):boolean{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const d=new Date(value+"T00:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value&&value>="1886-01-01"&&value<=new Date().toISOString().slice(0,10);
}
function dateFromGerman(value:string):string|undefined {
 const m=value.match(/^\s*(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{4})(?!\d)/);
 if(!m)return;
 const date=m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
 return validCalendarDate(date)?date:undefined;
}
function clean(value:string){return value.replace(/^\s*[\]:=)]+\s*/,"").trim();}
// Normalize separators only inside explicit labels, never in the value (especially the FIN).
function normalizeLabels(line:string) {
 return line.replace(/(?:^|\s)(?:[[(]\s*)?((?:[DP]\s*[.,·-]\s*[1-4]|2\s*[.,·]\s*[12]|[ABE]|C\s*\.\s*\d(?:\.\d)?))\s*[)\]]\s*[:=]?/gi,
   (_, code:string) => " " + code.replace(/[,·]/g, ".").replace(/\s/g,"") + ": ")
   .replace(/(^|\s)([DP]\s*[,·]\s*[1-4]|2\s*[,·]\s*[12])(?=[:\s])/gi,
     (_, space:string, code:string) => space + code.replace(/[,·]/g,"."))
   .trim();
}
function candidate(key:RegistrationKey,raw:string):string|undefined {
  const v=clean(raw);
  if(!v||v.length>120||/^[([]?(?:C[.]\s*\d|\d{1,2}\.\d{1,2})[)\s:]/i.test(v))return;
  switch(key){
  case "vin": {const compact=v.replace(/\s/g,"").toUpperCase();return /^[A-HJ-NPR-Z0-9]{17}$/.test(compact)?compact:undefined;}
  case "hsn":return /^\d{4}$/.test(v.replace(/\s/g,""))?v.replace(/\s/g,""):undefined;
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
// Explicit user-selected field: validate only the cropped value, never infer a
// field from unrelated words or repair ambiguous OCR characters.
export function parseSelectedRegistrationField(key:RegistrationKey,text:string):RegistrationFields{
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length!==1)return {};
 const line = normalizeLabels(lines[0]);
 const label = line.match(new RegExp(codePattern.source,"i"));
 const raw = label?.index===0 && normalizeCode(label[0])===normalizeCode(codes[key])
   ? line.slice(label[0].length) : line;
 const value=candidate(key,raw);
 return value?{[key]:value}:{};
}
function normalizeCode(raw:string){return raw.replace(/[^A-Z0-9]/gi,"").toUpperCase().replace(/^P2P4$/,"P2");}
export function parseRegistrationText(text:string):RegistrationFields {
  const lines=text.replace(/\r/g,"").split("\n").map(normalizeLabels).filter(Boolean);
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
      if(!raw&&markers.length===1&&lines[i+1]&&!new RegExp(codePattern.source,"i").test(lines[i+1]))raw=lines[i+1];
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
// OCR layout: group words by their printed baseline, regardless of Tesseract's
// reading order. Field labels form cell boundaries, including ignored fields.
export type RegistrationWord={text:string;confidence:number;bbox:{x0:number;y0:number;x1:number;y1:number}};
type OCRRow={words:RegistrationWord[];center:number;height:number};
const allCellCode=/^(?:[A-Z](?:[.\s-]*\d{1,2}){0,3}|\d{1,2}(?:[.\s-]*\d{1,2}){0,2})$/i;
function marker(raw:string):{key?:RegistrationKey;boundary:boolean}{
 const trimmed=raw.trim(), s=trimmed.replace(/^[\[(]+|[\]):]+$/g,"").trim();
 const norm=normalizeCode(s);
 const key=/^\d+$/.test(s) ? undefined : (Object.keys(codes) as RegistrationKey[]).find(k=>normalizeCode(codes[k])===norm);
 // Bare integers are values, not field labels, unless enclosed in brackets.
 const boundary=!!key||(/^[([]/.test(trimmed)&&allCellCode.test(s))||/^[A-Z][.-]\d(?:[.-]\d)*$/i.test(s)||/^\d{1,2}\.\d{1,2}$/.test(s);
 return {key,boundary};
}
export function parseRegistrationLayout(words:RegistrationWord[]):RegistrationFields {
 const usable=words.filter(w=>w.text.trim()&&w.confidence>=25&&w.bbox.x1>w.bbox.x0&&w.bbox.y1>w.bbox.y0);
 const rows:OCRRow[]=[];
 for(const w of usable.sort((a,b)=>a.bbox.y0-b.bbox.y0||a.bbox.x0-b.bbox.x0)){
  const h=w.bbox.y1-w.bbox.y0,center=(w.bbox.y1+w.bbox.y0)/2;
  let row=rows.find(r=>Math.abs(center-r.center)<=Math.max(4,Math.min(h,r.height)*0.55));
  if(!row){row={words:[],center,height:h};rows.push(row);}
  row.words.push(w);row.height=Math.max(h,row.height);
 }
 rows.sort((a,b)=>a.center-b.center);
 const result:RegistrationFields={}, conflicts=new Set<RegistrationKey>();
 function record(key:RegistrationKey,value:string){if(conflicts.has(key))return;if(result[key]&&result[key]!==value){delete result[key];conflicts.add(key);}else result[key]=value;}
 const tagged=rows.map(row=>{
  const ws=row.words.sort((a,b)=>a.bbox.x0-b.bbox.x0);
  const tags:{start:number;end:number;key?:RegistrationKey}[]=[];
  for(let i=0;i<ws.length;i++){
   let mark=marker(ws[i].text),end=i;
   // OCR often separates punctuation and the digits of a printed label.
   if(!mark.boundary&&i+1<ws.length&&ws[i+1].bbox.x0-ws[i].bbox.x1<=row.height*0.75){
    const pair = ws[i].text + ws[i+1].text;
    if (i+2 < ws.length && /[.,·-]$/.test(pair) && ws[i+2].bbox.x0-ws[i+1].bbox.x1<=row.height*0.75) {
      const joined = marker(pair + ws[i+2].text);
      if (joined.boundary) {mark=joined;end=i+2;}
    }
    if (!mark.boundary) {
      const joined=marker(pair);
      if(joined.boundary){mark=joined;end=i+1;}
    }
   }
   if(mark.boundary){
    // A, B and E can also be letters in a plate or model. Only treat bare
    // letters as labels at a cell edge or after a substantial visual gap.
    if(!/^\(?[ABE]\)?[:)]?$/i.test(ws[i].text)||i===0||/^[([]/.test(ws[i].text)||ws[i].bbox.x0-ws[i-1].bbox.x1>row.height*1.1){
     tags.push({start:i,end,key:mark.key});i=end;
    }
   }
  }
  return {row,ws,tags};
 });
 for(let ri=0;ri<tagged.length;ri++){
  const {row,ws,tags}=tagged[ri];
  for(let ti=0;ti<tags.length;ti++){
   const tag=tags[ti],key=tag.key;if(!key)continue;
   const label=ws[tag.start], labelEnd=ws[tag.end].bbox.x1;
   const next=tags[ti+1];
   const same=ws.slice(tag.end+1,next?.start??ws.length);
   const nearby:RegistrationWord[]=[];
   for(const w of same){
    const prev=nearby[nearby.length-1];
    if(w.bbox.x0-(prev?.bbox.x1??labelEnd)>row.height*2.8)break;
    nearby.push(w);
   }
   const inline=candidate(key,nearby.map(w=>w.text).join(" "));
   if(inline){record(key,inline);continue;}
   // Value directly beneath the label, bounded by the neighbouring cell.
   // Keep only the closest row; never cross another labelled field.
   const left=label.bbox.x0-row.height*0.6;
   const right=next?ws[next.start].bbox.x0-row.height*0.15:label.bbox.x0+row.height*17;
   for(let j=ri+1;j<tagged.length;j++){
    const below=tagged[j],distance=below.row.center-row.center;
    if(distance>row.height*3.1)break;
    if(below.tags.some(t=>below.ws[t.start].bbox.x0>=left&&below.ws[t.start].bbox.x0<right))break;
    const inside=below.ws.filter(w=>w.bbox.x0>=left&&w.bbox.x0<right&&w.bbox.x1<=right+row.height*0.2);
    if(!inside.length)continue;
    if(inside[0].bbox.x0-label.bbox.x0>row.height*2.8)break;
    const group:RegistrationWord[]=[];
    for(const w of inside){if(group.length&&w.bbox.x0-group[group.length-1].bbox.x1>below.row.height*2.2)break;group.push(w);}
    const value=candidate(key,group.map(w=>w.text).join(" "));
    if(value)record(key,value);
    break;
   }
  }
 }
 return result;
}
// Agreement across independently segmented OCR passes; disagreement is omitted.
export function mergeRegistrationFields(...sources:RegistrationFields[]):RegistrationFields{
 const out:RegistrationFields={};
 for(const key of Object.keys(codes) as RegistrationKey[]){
  const values=Array.from(new Set(sources.map(s=>s[key]).filter((v):v is string=>!!v)));
  if(values.length===1)out[key]=values[0];
 }
 return out;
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

