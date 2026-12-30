import type {AppData} from "./workshop-types";
export type SearchKind="customers"|"vehicles"|"orders"|"inventory";
export type SearchHit={kind:SearchKind;id:string;title:string;subtitle:string};
type Entry=SearchHit&{terms:(string|null|undefined)[];identifiers?: (string|null|undefined)[]};
const fold=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ß/g,"ss").trim();
const compact=(s:string)=>fold(s).replace(/[^a-z0-9]/g,"");
const plate=(s:string)=>s.startsWith("ANFRAGE-")?"Kennzeichen offen":s;
type IndexedEntry = { hit: SearchHit; terms: string[]; ids: string[] };
const present = (value: string | null | undefined): value is string => !!value;
function match({ terms, ids }: IndexedEntry, q: string, cq: string, tokens: string[]): number {
 if(cq.length>=2&&ids.some(id=>id===cq))return 100;
 if(cq.length>=3&&ids.some(id=>id.startsWith(cq)))return 80;
 if(terms.some(t=>t===q))return 70;
 if(terms.some(t=>t.startsWith(q)))return 60;
 if(terms.some(t=>t.includes(q)))return 50;
 if(cq.length>=3&&ids.some(id=>id.includes(cq)))return 40;
 if(tokens.every(token=>terms.some(t=>t.includes(token))))return 30;
 return 0;
}
type SearchData = Pick<AppData, "customers" | "vehicles" | "workOrders" | "parts">;

function indexEntries(data: SearchData, allowed: readonly string[]) {
 const entries: IndexedEntry[] = [];
 function add({ terms, identifiers, ...hit }: Entry) {
   entries.push({hit, terms: [hit.title, ...terms].filter(present).map(fold),
     ids: (identifiers ?? []).filter(present).map(compact)});
 }
 if(allowed.includes("customers"))for(const c of data.customers)add({kind:"customers",id:c.id,title:c.name,subtitle:c.vehicles.length+" Fahrzeuge",terms:[c.name,c.phone,c.whatsapp,c.email,...c.vehicles.map(v=>plate(v.licensePlate))],identifiers:[c.phone,c.whatsapp,...c.vehicles.map(v=>plate(v.licensePlate))]});
 if(allowed.includes("vehicles"))for(const v of data.vehicles)add({kind:"vehicles",id:v.id,title:[v.brand,v.model].filter(Boolean).join(" "),subtitle:[plate(v.licensePlate),v.customer?.name].filter(Boolean).join(" · "),terms:[v.brand,v.model,plate(v.licensePlate),v.vin,v.customer?.name,v.hsn,v.tsn],identifiers:[plate(v.licensePlate),v.vin,v.hsn,v.tsn]});
 if(allowed.includes("orders"))for(const o of data.workOrders)add({kind:"orders",id:o.id,title:o.number,subtitle:[plate(o.vehicle.licensePlate),o.vehicle.brand,o.vehicle.model,o.customer.name].filter(Boolean).join(" · "),terms:[o.number,o.customer.name,plate(o.vehicle.licensePlate),o.vehicle.vin,o.vehicle.brand,o.vehicle.model,o.customerComplaint],identifiers:[o.number,plate(o.vehicle.licensePlate),o.vehicle.vin]});
 if(allowed.includes("inventory"))for(const p of data.parts)add({kind:"inventory",id:p.id,title:p.name,subtitle:p.sku+" · "+p.quantity+" Stk.",terms:[p.name,p.sku,p.ean,p.oeNumber,p.manufacturerNumber,p.manufacturer],identifiers:[p.sku,p.ean,p.oeNumber,p.manufacturerNumber]});
 return entries;
}

// One lazy index per mounted workspace and role. No customer data is cached globally.
export function createQuickSearch(data: SearchData, allowed: readonly string[]) {
 let index: IndexedEntry[] | undefined;
 return (raw: string) => {
   const q = fold(raw.trim().slice(0, 120));
   const cq = compact(q);
   const hits: SearchHit[] = [];
   if (cq.length < 2) return {hits, total: 0};
   const tokens = q.split(/\s+/);
   index ??= indexEntries(data, allowed);
   const ranked: {hit: SearchHit; score: number}[] = [];
   for (const entry of index) {
     const score = match(entry, q, cq, tokens);
     if (score) ranked.push({hit: entry.hit, score});
   }
   ranked.sort((a,b) => b.score - a.score || a.hit.title.localeCompare(b.hit.title, "de"));
   const counts: Partial<Record<SearchKind, number>> = {};
   for (const {hit} of ranked) {
     if ((counts[hit.kind] ?? 0) >= 4) continue;
     counts[hit.kind] = (counts[hit.kind] ?? 0) + 1;
     hits.push({...hit});
   }
   return {hits, total: ranked.length};
 };
}

export function quickSearch(data: AppData, raw: string, allowed: readonly string[]) {
 return createQuickSearch(data, allowed)(raw);
}
