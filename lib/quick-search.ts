import type {AppData} from "./workshop-types";
export type SearchKind="customers"|"vehicles"|"orders"|"inventory";
export type SearchHit={kind:SearchKind;id:string;title:string;subtitle:string};
type Entry=SearchHit&{terms:(string|null|undefined)[];identifiers?: (string|null|undefined)[]};
const fold=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ß/g,"ss").trim();
const compact=(s:string)=>fold(s).replace(/[^a-z0-9]/g,"");
const plate=(s:string)=>s.startsWith("ANFRAGE-")?"Kennzeichen offen":s;
function match(entry:Entry,query:string):number{
 const q=fold(query),cq=compact(query);
 const ids=(entry.identifiers??[]).filter((x):x is string=>!!x).map(compact);
 if(cq.length>=2&&ids.some(id=>id===cq))return 100;
 if(cq.length>=3&&ids.some(id=>id.startsWith(cq)))return 80;
 const terms=[entry.title,...entry.terms].filter((x):x is string=>!!x).map(fold);
 if(terms.some(t=>t===q))return 70;
 if(terms.some(t=>t.startsWith(q)))return 60;
 if(terms.some(t=>t.includes(q)))return 50;
 if(cq.length>=3&&ids.some(id=>id.includes(cq)))return 40;
 if(q.split(/\s+/).every(token=>terms.some(t=>t.includes(token))))return 30;
 return 0;
}
export function quickSearch(data:AppData,raw:string,allowed:readonly string[]){
 const query=raw.trim().slice(0,120);
 if(compact(query).length<2)return {hits:[] as SearchHit[],total:0};
 const entries:Entry[]=[];
 if(allowed.includes("customers"))for(const c of data.customers)entries.push({kind:"customers",id:c.id,title:c.name,subtitle:c.vehicles.length+" Fahrzeuge",terms:[c.name,c.phone,c.whatsapp,c.email,...c.vehicles.map(v=>plate(v.licensePlate))],identifiers:[c.phone,c.whatsapp,...c.vehicles.map(v=>plate(v.licensePlate))]});
 if(allowed.includes("vehicles"))for(const v of data.vehicles)entries.push({kind:"vehicles",id:v.id,title:[v.brand,v.model].filter(Boolean).join(" "),subtitle:[plate(v.licensePlate),v.customer?.name].filter(Boolean).join(" · "),terms:[v.brand,v.model,plate(v.licensePlate),v.vin,v.customer?.name,v.hsn,v.tsn],identifiers:[plate(v.licensePlate),v.vin,v.hsn,v.tsn]});
 if(allowed.includes("orders"))for(const o of data.workOrders)entries.push({kind:"orders",id:o.id,title:o.number,subtitle:[plate(o.vehicle.licensePlate),o.vehicle.brand,o.vehicle.model,o.customer.name].filter(Boolean).join(" · "),terms:[o.number,o.customer.name,plate(o.vehicle.licensePlate),o.vehicle.vin,o.vehicle.brand,o.vehicle.model,o.customerComplaint],identifiers:[o.number,plate(o.vehicle.licensePlate),o.vehicle.vin]});
 if(allowed.includes("inventory"))for(const p of data.parts)entries.push({kind:"inventory",id:p.id,title:p.name,subtitle:p.sku+" · "+p.quantity+" Stk.",terms:[p.name,p.sku,p.ean,p.oeNumber,p.manufacturerNumber,p.manufacturer],identifiers:[p.sku,p.ean,p.oeNumber,p.manufacturerNumber]});
 const ranked=entries.map(e=>({entry:e,score:match(e,query)})).filter(e=>e.score>0).sort((a,b)=>b.score-a.score||a.entry.title.localeCompare(b.entry.title,"de"));
 // Preserve a bounded, useful mix of result categories on small screens.
 const counts:Partial<Record<SearchKind,number>>={};
 const hits:SearchHit[]=[];
 for(const {entry} of ranked){if((counts[entry.kind]??0)>=4)continue;counts[entry.kind]=(counts[entry.kind]??0)+1;hits.push({kind:entry.kind,id:entry.id,title:entry.title,subtitle:entry.subtitle});}
 return {hits,total:ranked.length};
}
