export const purchaseStatuses = ["PLANNED","ORDERED","PARTIAL","RECEIVED","CANCELLED"] as const;
export type PurchaseStatus = typeof purchaseStatuses[number];
export class PurchaseError extends Error {constructor(message:string,public status=400){super(message);}}
export function requiredText(v:unknown,label:string,max=160):string {
 if(typeof v!=="string"||!v.trim()||v.trim().length>max)throw new PurchaseError(label+" ist ungültig.");
 return v.trim();
}
export function optionalText(v:unknown,max=500):string|null {
 if(v===undefined||v===null||v==="")return null;
 if(typeof v!=="string"||v.trim().length>max)throw new PurchaseError("Text ist zu lang oder ungültig.");
 return v.trim()||null;
}
export function requestId(v:unknown){
 if(typeof v!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw new PurchaseError("Ungültige Vorgangs-ID.");
 return v;
}
export function positiveQuantity(v:unknown){
 if(typeof v!=="string"&&typeof v!=="number")throw new PurchaseError("Ungültige Menge.");
 const n=Number(v);
 if(!Number.isSafeInteger(n)||n<1||n>1000000)throw new PurchaseError("Menge muss zwischen 1 und 1.000.000 liegen.");
 return n;
}
export function priceCents(v:unknown){
 if(typeof v!=="string"||!/^\d{1,7}(?:[.,]\d{1,2})?$/.test(v.trim()))throw new PurchaseError("Ungültiger Einkaufspreis.");
 const [whole,fraction=""]=v.trim().replace(",",".").split(".");
 return Number(whole)*100+Number(fraction.padEnd(2,"0"));
}
export function expectedDate(v:unknown){
 if(!v)return null;
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))throw new PurchaseError("Ungültiges Lieferdatum.");
 const d=new Date(v+"T00:00:00Z");
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)throw new PurchaseError("Ungültiges Lieferdatum.");
 return v;
}
export function transition(from:PurchaseStatus,to:unknown):to is "ORDERED"|"CANCELLED"{
 return (from==="PLANNED"&&to==="ORDERED")||(["PLANNED","ORDERED","PARTIAL"].includes(from)&&to==="CANCELLED");
}
export function receiptPlan(order:{status:PurchaseStatus;quantity:number;receivedQuantity:number},quantity:number){
 if(!["ORDERED","PARTIAL"].includes(order.status))throw new PurchaseError("Nur bestellte Artikel können gebucht werden.",409);
 const amount=positiveQuantity(quantity);
 const receivedQuantity=order.receivedQuantity+amount;
 if(receivedQuantity>order.quantity)throw new PurchaseError("Menge überschreitet die offene Bestellung.",409);
 return {receivedQuantity,status:receivedQuantity===order.quantity?"RECEIVED" as const:"PARTIAL" as const};
}
