import type { RegistrationFields } from "./vehicle-registration";
export type CataloguePublicInfo={generation?:string;variant?:string;yearFrom:number;yearTo:number|null;fuelOptions?:string[];powerPs?:number;powerBhp?:number;publishedKw?:number;body?:string;seats?:number;sourceUrl:string};
export type CatalogueEntry={fields:RegistrationFields;referenceYear?:string;source:"Werkstattbestand"|"EEA"|"autoseeker.eu"|"cardata.wiki";engine?:string;publicInfo?:CataloguePublicInfo};
export function catalogueYearLabel(e:CatalogueEntry):string|undefined{
 const p=e.publicInfo;return p?p.yearFrom+"–"+(p.yearTo??"offen"):e.referenceYear;
}
export function cataloguePowerLabel(e:CatalogueEntry):string|undefined{
 const p=e.publicInfo;if(e.fields.powerKw)return e.fields.powerKw+" kW";
 if(p?.publishedKw)return p.publishedKw+" kW (Katalogwert)";
 if(p?.powerBhp)return p.powerBhp+" bhp (≈ "+Math.round(p.powerBhp*0.745699872)+" kW)";
 if(p?.powerPs)return p.powerPs+" PS (Beispielmotor)";
}
export function catalogueEntryLabel(e:CatalogueEntry):string{
 const p=e.publicInfo;return [e.fields.brand,e.fields.model,p?.generation&&p.generation!==e.fields.model?p.generation:undefined,p?.variant,cataloguePowerLabel(e),e.fields.displacementCc?e.fields.displacementCc+" cm³":undefined,e.fields.fuelType,catalogueYearLabel(e),e.source].filter(Boolean).join(" · ");
}
export type CatalogueQuery={brand?:string;model?:string;hsn?:string;tsn?:string;powerKw?:string;fuelType?:string;year?:string;displacementCc?:string;prefix?:string};
const clean=(v:unknown,max=60)=>typeof v==="string"?v.trim().slice(0,max):"";
const norm=(v:unknown)=>clean(v).normalize("NFKC").toUpperCase();
const num=(v:unknown,max:number)=>{const s=String(v??"").trim();if(!/^\d+(?:[.,]0+)?$/.test(s))return;const n=Number(s.replace(",","."));return n>0&&n<=max?String(n):undefined;};
export const validHsn=(s:string)=>/^\d{4}$/.test(s)&&s!=="0000";
export const validTsn=(s:string)=>/^[A-Z0-9]{3,8}$/.test(s)&&!/^000/.test(s);
export function catalogueQuery(raw:unknown):CatalogueQuery{
 if(!raw||typeof raw!=="object")throw Error("Ungültige Suche.");
 const r=raw as Record<string,unknown>,q:CatalogueQuery={};
 for(const k of ["brand","model","hsn","tsn","powerKw","fuelType","year","displacementCc","prefix"] as const){
  if(r[k]===undefined||r[k]==="")continue;
  if(typeof r[k]!=="string"||r[k].length>60)throw Error("Ungültige Suchangabe.");
  const v=norm(r[k]);if(v)q[k]=v;
 }
 if(q.hsn&&!validHsn(q.hsn)||q.tsn&&!validTsn(q.tsn)||q.prefix&&!/^[A-HJ-NPR-Z0-9]{10}$/.test(q.prefix)||q.year&&!/^\d{4}$/.test(q.year)||q.powerKw&&!num(q.powerKw,2500)||q.displacementCc&&!num(q.displacementCc,30000))throw Error("HSN/TSN, FIN-Muster und Zahlen bitte prüfen.");
 if(q.powerKw)q.powerKw=num(q.powerKw,2500);if(q.displacementCc)q.displacementCc=num(q.displacementCc,30000);
 if(q.tsn&&!q.hsn)throw Error("TSN bitte zusammen mit HSN eingeben.");
 if(!q.prefix&&!q.hsn&&!q.brand&&!q.model)throw Error("Bitte FIN, HSN oder Marke/Modell eingeben.");
 return q;
}
export function normalizeFuel(v:unknown):string|undefined{
 const s=norm(v);const map:Record<string,string>={"PETROL":"Benzin","GASOLINE":"Benzin","BENZIN":"Benzin","DIESEL":"Diesel","ELECTRIC":"Elektro","ELECTRICITY":"Elektro","ELEKTRO":"Elektro","HYBRID":"Hybrid","LPG":"Flüssiggas","CNG":"Erdgas","HYDROGEN":"Wasserstoff","WASSERSTOFF":"Wasserstoff","PETROL/ELECTRIC":"Hybrid","DIESEL/ELECTRIC":"Hybrid"};
 return map[s];
}
export function fromWorkshop(r:Record<string,unknown>):CatalogueEntry|null{
 const brand=clean(r.brand),model=clean(r.model);if(!brand||!model||/^(test|unbekannt|offen|fahrzeug)$/i.test(brand)||/^(test|unbekannt|offen|fahrzeug)$/i.test(model))return null;
 const fields:RegistrationFields={brand,model};
 const hsn=norm(r.hsn),tsn=norm(r.tsn);
 if(validHsn(hsn))fields.hsn=hsn;if(validHsn(hsn)&&validTsn(tsn))fields.tsn=tsn;
 const power=num(r.powerKw,2500),cc=num(r.displacementCc,30000),fuel=normalizeFuel(r.fuelType);
 if(power)fields.powerKw=power;if(cc)fields.displacementCc=cc;if(fuel)fields.fuelType=fuel;
 const type=clean(r.typeVariant);if(type)fields.typeVariant=type;
 // Never copy the individual VIN, plate, customer, registration date or mileage.
 const year=num(r.year,2100);return {fields,referenceYear:year&&Number(year)>=1886?year:undefined,source:"Werkstattbestand",engine:clean(r.engine)||undefined};
}
export function matchesCatalogue(e:CatalogueEntry,q:CatalogueQuery){
 const f=e.fields;
 const p=e.publicInfo;
 const powerEstimate=e.source==="cardata.wiki"&&p?.powerBhp?Math.round(p.powerBhp*0.745699872):undefined;
 return (!q.prefix||e.source==="Werkstattbestand")&&(!q.brand||norm(f.brand).includes(q.brand))&&(!q.model||[f.model,p?.generation,p?.variant].some(v=>norm(v).includes(q.model!)))&&
 (!q.hsn||f.hsn===q.hsn)&&(!q.tsn||!!f.tsn&&f.tsn.startsWith(q.tsn))&&
 (!q.powerKw||(f.powerKw?f.powerKw===q.powerKw:powerEstimate!==undefined&&Math.abs(Number(q.powerKw)-powerEstimate)<=1))&&(!q.displacementCc||f.displacementCc===q.displacementCc)&&
 (!q.fuelType||norm(f.fuelType)===q.fuelType||!!p?.fuelOptions?.some(v=>norm(v)===q.fuelType))&&
 (!q.year||(p?Number(q.year)>=p.yearFrom&&Number(q.year)<=(p.yearTo??2026):!!e.referenceYear&&e.referenceYear===q.year));
}
export function uniqueCatalogue(rows:CatalogueEntry[]):CatalogueEntry[]{
 const seen=new Set<string>();return rows.filter(e=>{const key=JSON.stringify([e.fields,e.referenceYear,e.engine,e.source,e.publicInfo]);if(seen.has(key))return false;seen.add(key);return true;});
}
// RFC-style CSV with comma/semicolon/tab delimiter, including escaped quotes.
function readCsv(text:string):string[][]{
 const head=text.replace(/^\uFEFF/,"").split(/\r?\n/,1)[0];const sep=head.includes("\t")?"\t":head.split(";").length>head.split(",").length?";":",";
 const rows:string[][]=[];let row:string[]=[],field="",quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else if(quoted||!field)quoted=!quoted;else field+=c;}
  else if(!quoted&&c===sep){row.push(field);field="";}
  else if(!quoted&&(c==="\n"||c==="\r")){if(c==="\r"&&text[i+1]==="\n")i++;row.push(field);if(row.some(Boolean))rows.push(row);row=[];field="";}
  else field+=c;
 }
 if(quoted)throw Error("CSV enthält nicht geschlossene Anführungszeichen.");
 row.push(field);if(row.some(Boolean))rows.push(row);return rows;
}
const header=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,"");
export function parseEeaCsv(text:string):CatalogueEntry[]{
 if(text.length>20_000_000)throw Error("CSV zu groß. Bitte einen gefilterten EEA-Export (max. 20 MB) verwenden.");
 const rows=readCsv(text.replace(/^\uFEFF/,""));const headers=(rows.shift()??[]).map(header);
 const idx=(...names:string[])=>headers.findIndex(h=>names.includes(h));
 const b=idx("mk","make","fabrikmarke"),m=idx("cn","commercialname","handelsname"),p=idx("epkw","ep","enginepower","enginepowerkw"),d=idx("eccm3","ec","enginecapacity","enginecapacitycm3"),f=idx("ft","fueltype"),y=idx("year","registrationyear"),t=idx("t","type"),fm=idx("fm","fuelmode");
 if(b<0||m<0||p<0||f<0)throw Error("Kein passender EEA-Pkw-CSV-Export. Benötigt: Make, Commercial name, Engine power, Fuel type.");
 const result:CatalogueEntry[]=[];
 for(const r of rows){
  const brand=clean(r[b]),model=clean(r[m]);if(!brand||!model)continue;
  const fields:RegistrationFields={brand,model},kw=num(r[p],2500),cc=num(r[d],30000),fuel=/^(H|HYBRID|PHEV|HEV)$/i.test(clean(r[fm]))?"Hybrid":normalizeFuel(r[f]),ty=clean(r[t]);
  if(kw)fields.powerKw=kw;if(cc)fields.displacementCc=cc;if(fuel)fields.fuelType=fuel;if(ty)fields.typeVariant=ty;
  const year=num(r[y],2100);result.push({fields,referenceYear:year&&Number(year)>=2010?year:undefined,source:"EEA"});
 }
 const unique=uniqueCatalogue(result);if(!unique.length)throw Error("Keine Fahrzeugvarianten im Export gefunden.");if(unique.length>50000)throw Error("Bitte Export auf maximal 50.000 Fahrzeugvarianten filtern.");return unique;
}
