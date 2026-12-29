import type {PartCatalogFields} from "./part-catalogue";
import type {Vehicle,WorkOrder} from "./workshop-types";
export type FitmentPart=PartCatalogFields & {id:string;name:string;sku:string;quantity:number};
export const referenceTypes=["oeNumber","manufacturerNumber","ean","sku"] as const;
export type ReferenceType=typeof referenceTypes[number];
export const referenceLabels:Record<ReferenceType,string>={oeNumber:"OE / OEM-Nummer",manufacturerNumber:"Hersteller-Artikelnummer",ean:"EAN / GTIN",sku:"Lager-Artikelnummer (SKU)"};
export type PartReference={type:ReferenceType;code:string;manufacturer?:string};
const clean=(v:unknown)=>typeof v==="string"?v.trim():"";
// Only ignore letter case and spaces in printed numbers. Preserve leading zeros,
// punctuation, revisions and suffixes; do not infer supersessions or cross-references.
export function normalizeReference(value:unknown){
 const s=clean(value);if(!s||s.length>128||!/^[A-Za-z0-9 ._\/-]+$/.test(s)||!/[A-Za-z0-9]/.test(s))return "";
 return s.replace(/ /g,"").toUpperCase();
}
function normalizeMaker(v:unknown){return clean(v).replace(/\s+/g," ").toLocaleUpperCase("de-DE");}
export function lookupPartReference<T extends FitmentPart>(parts:readonly T[],ref:PartReference){
 const code=normalizeReference(ref.code),maker=normalizeMaker(ref.manufacturer);
 if(!referenceTypes.includes(ref.type)||!code)return {valid:false,matches:[] as T[]};
 const matches=parts.filter(p=>normalizeReference(p[ref.type])===code&&(ref.type!=="manufacturerNumber"||!maker||normalizeMaker(p.manufacturer)===maker));
 return {valid:true,matches:[...matches].sort((a,b)=>Number(b.quantity>0)-Number(a.quantity>0)||a.name.localeCompare(b.name,"de"))};
}
type VehicleKey=Pick<Vehicle,"id"|"brand"|"model"|"hsn"|"tsn"|"vin"|"typeVariant"|"fuelType"|"powerKw"|"displacementCc"|"engine"|"year">;
const hsn=(v:unknown)=>/^\d{4}$/.test(clean(v))&&clean(v)!=="0000"?clean(v):"";
const tsn=(v:unknown)=>{const s=clean(v).toUpperCase();return /^[A-Z0-9]{3,8}$/.test(s)&&!s.startsWith("000")?s:"";};
export function sameTechnicalReference(a:VehicleKey,b:VehicleKey){
 // Full stored HSN and TSN must agree. Known contradictions in engine, power,
 // fuel, displacement or type exclude a reference vehicle. Even this is not fitment.
 if(a.id===b.id||!hsn(a.hsn)||!tsn(a.tsn)||hsn(a.hsn)!==hsn(b.hsn)||tsn(a.tsn)!==tsn(b.tsn))return false;
 for(const k of ["brand","model","typeVariant","fuelType","powerKw","displacementCc","engine"] as const){
  const x=a[k],y=b[k];if(x!==null&&x!==undefined&&x!==""&&y!==null&&y!==undefined&&y!==""&&String(x).trim().toUpperCase()!==String(y).trim().toUpperCase())return false;
 }
 return true;
}
export type PartHistory<T extends FitmentPart=FitmentPart>={part:T;vehicleOrders:number;referenceOrders:number;quantity:number;ownOrderIds:string[]};
// Counts *booked* material in closed orders only. An order booking is not
// evidence of installation or future compatibility. Do not expose other vehicles.
export function priorPartBookings<T extends FitmentPart>(parts:readonly T[],orders:readonly Pick<WorkOrder,"id"|"status"|"vehicle"|"parts">[],vehicle:VehicleKey):PartHistory<T>[]{
 const byPart=new Map(parts.map(p=>[p.id,p]));
 const usage=new Map<string,PartHistory<T>>();
 for(const order of orders){
  if(!["FERTIG","BEZAHLT","ABGEHOLT"].includes(order.status)||!order.vehicle)continue;
  const own=order.vehicle.id===vehicle.id;
  if(!own&&!sameTechnicalReference(vehicle,order.vehicle))continue;
  const seen=new Set<string>();
  for(const item of order.parts){
   if(!item.partId||!Number.isFinite(item.quantity)||item.quantity<=0)continue;
   const part=byPart.get(item.partId);if(!part)continue;
   let row=usage.get(part.id);
   if(!row){row={part,vehicleOrders:0,referenceOrders:0,quantity:0,ownOrderIds:[]};usage.set(part.id,row);}
   if(own)row.quantity+=item.quantity;
   if(!seen.has(part.id)){seen.add(part.id);if(own){row.vehicleOrders++;row.ownOrderIds.push(order.id);}else row.referenceOrders++;}
  }
 }
 return Array.from(usage.values()).sort((a,b)=>b.vehicleOrders-a.vehicleOrders||b.referenceOrders-a.referenceOrders||a.part.name.localeCompare(b.part.name,"de"));
}
export function hasVehicleIdentification(vehicle:VehicleKey){
 return /^[A-HJ-NPR-Z0-9]{17}$/.test(clean(vehicle.vin).toUpperCase())||!!(hsn(vehicle.hsn)&&tsn(vehicle.tsn));
}
export type ManualEvidence={source:string;confirmed:boolean};
export function canConfirmPart(vehicle:VehicleKey,part:FitmentPart,reference:PartReference,evidence:ManualEvidence){
 const source=clean(evidence.source);
 if(!hasVehicleIdentification(vehicle)||!evidence.confirmed||source.length<5||source.length>240)return false;
 if(reference.type!=="oeNumber"&&reference.type!=="manufacturerNumber")return false;
 if(reference.type==="manufacturerNumber"&&(!normalizeMaker(reference.manufacturer)||normalizeMaker(part.manufacturer)!==normalizeMaker(reference.manufacturer)))return false;
 return lookupPartReference([part],reference).matches.length===1;
}
export function fitmentProtocol(vehicle:VehicleKey,part:FitmentPart,reference:PartReference,evidence:ManualEvidence,now:Date){
 if(!canConfirmPart(vehicle,part,reference,evidence))throw Error("Prüfnachweis unvollständig.");
 return ["F.E.K Autopflege – manueller Teileabgleich","Zeit: "+new Intl.DateTimeFormat("de-DE",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Berlin"}).format(now),"Fahrzeug: "+vehicle.brand+" "+vehicle.model,"Interne Fahrzeug-ID: "+vehicle.id,"HSN / TSN: "+[vehicle.hsn,vehicle.tsn].filter(Boolean).join(" / "),"Motor / Typ: "+[vehicle.engine,vehicle.typeVariant].filter(Boolean).join(" / "),"Artikel: "+part.name,"SKU: "+part.sku,referenceLabels[reference.type]+": "+reference.code,"Hersteller: "+(part.manufacturer||"–"),"Quelle / Beleg: "+evidence.source,"Bestätigung: Benutzer hat Fahrzeugzuordnung und Einschränkungen manuell geprüft.","Kein automatischer Kompatibilitätsnachweis. Keine Speicherung im System."].join("\n");
}
