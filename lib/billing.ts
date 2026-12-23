import type {Invoice} from "./workshop-types";

export type DocumentKind="Rechnung"|"Angebot";
export type LineCategory="labor"|"material";
export type DraftLine={category:LineCategory;description:string;quantity:string;unitPrice:string};
export type DocumentLine={category:LineCategory;description:string;quantity:number;unitPrice:number;amount:number};
export const MAX_LINES=50;
export class BillingError extends Error{}
function fail(message:string):never {throw new BillingError(message);}
function scaled(value:unknown,decimals:number,label:string,max:number):number{
  if(typeof value!=="string"&&typeof value!=="number")fail(label+" ist ungültig.");
  const s=String(value).trim().replace(",",".");
  if(!new RegExp("^\\d+(?:\\.\\d{1,"+decimals+"})?$").test(s))fail(label+" ist ungültig.");
  const [whole,fraction=""]=s.split(".");
  const n=Number(whole)*10**decimals+Number(fraction.padEnd(decimals,"0"));
  if(!Number.isSafeInteger(n)||n>max)fail(label+" ist zu groß.");
  return n;
}
export function calculateDocument(raw:unknown,discount:unknown,vat:unknown){
  if(!Array.isArray(raw)||!raw.length||raw.length>MAX_LINES)fail("Bitte 1 bis "+MAX_LINES+" Positionen angeben.");
  let labor=0,material=0;
  const lines:DocumentLine[]=raw.map((item:any)=>{
    if(!item||!["labor","material"].includes(item.category)||typeof item.description!=="string"||!item.description.trim()||item.description.trim().length>240)fail("Bitte gültige Positionsbeschreibung (max. 240 Zeichen) eingeben.");
    const quantity=scaled(item.quantity,3,"Menge",1000000);
    const price=scaled(item.unitPrice,2,"Einzelpreis",100000000);
    if(quantity===0)fail("Menge muss größer als null sein.");
    const amount=Math.round(quantity*price/1000);
    if(item.category==="labor")labor+=amount;else material+=amount;
    return {category:item.category,description:item.description.trim(),quantity:quantity/1000,unitPrice:price/100,amount:amount/100};
  });
  const discountCents=scaled(discount,2,"Rabatt",100000000);
  const vatBasis=scaled(vat,2,"MwSt.",10000);
  const subtotal=labor+material;
  if(subtotal>100000000||discountCents>subtotal)fail("Belegbetrag oder Rabatt ist ungültig.");
  const net=subtotal-discountCents;
  const tax=Math.round(net*vatBasis/10000);
  return {lines,laborCost:labor/100,partsCost:material/100,discount:discountCents/100,vatRate:vatBasis/100,net:net/100,tax:tax/100,total:(net+tax)/100};
}
export function parseDocumentDate(value:unknown,label:string):string|undefined{
  if(value===undefined||value==="")return undefined;
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail(label+" ist ungültig.");
  const date=new Date(value+"T00:00:00Z");
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)fail(label+" ist ungültig.");
  return value;
}
export const isInvoice=(i:Invoice)=>i.type==="Rechnung";
export const isPaid=(i:Invoice)=>isInvoice(i)&&i.status==="BEZAHLT";
export const isPartial=(i:Invoice)=>isInvoice(i)&&["TEILZAHLUNG","TEILWEISE_BEZAHLT"].includes(i.status);
export function invoiceAmounts(i:Pick<Invoice,"laborCost"|"partsCost"|"discount"|"total">){
 const net=Math.round((i.laborCost+i.partsCost-i.discount)*100)/100;
 return {net,tax:Math.round((i.total-net)*100)/100,gross:i.total};
}
export function summarizeDocuments(invoices:Invoice[]){
 const bills=invoices.filter(isInvoice),quotes=invoices.filter(i=>i.type==="Angebot");
 const paid=bills.filter(isPaid),open=bills.filter(i=>!isPaid(i));
 const sum=(list:Invoice[])=>Math.round(list.reduce((n,i)=>n+i.total,0)*100)/100;
 return {bills:bills.length,quotes:quotes.length,quoteValue:sum(quotes),gross:sum(bills),net:Math.round(bills.reduce((n,i)=>n+invoiceAmounts(i).net,0)*100)/100,tax:Math.round(bills.reduce((n,i)=>n+invoiceAmounts(i).tax,0)*100)/100,paid:sum(paid),open:sum(open),openCount:open.length,partialCount:bills.filter(isPartial).length};
}
export function berlinMonth(value:Date|string){
 const date=new Date(value);if(!Number.isFinite(date.getTime()))return "";
 const fields=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit"}).formatToParts(date);
 return fields.find(x=>x.type==="year")!.value+"-"+fields.find(x=>x.type==="month")!.value;
}
export function monthlyDocuments(invoices:Invoice[],months:number,now=new Date()){
 const [year,month]=berlinMonth(now).split("-").map(Number);
 return Array.from({length:months},(_,i)=>{
 const d=new Date(Date.UTC(year,month-months+i,1,12));
 const key=berlinMonth(d);
 return {key,label:d.toLocaleDateString("de-DE",{month:"short",year:"2-digit",timeZone:"Europe/Berlin"}),...summarizeDocuments(invoices.filter(v=>berlinMonth(v.issuedAt)===key))};
 });
}
export function csvCell(value:unknown){
 let s=String(value??"");if(/^[\s\u0000-\u001f]*[=+\-@]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
export function documentCsv(invoices:Invoice[]){
 const money=(n:number)=>n.toFixed(2).replace(".",",");
 const header=["Belegnummer","Belegart","Kunde","Belegdatum","Status","Netto EUR","MwSt. EUR","Brutto EUR"];
 return "\uFEFF"+[header,...invoices.map(i=>{const a=invoiceAmounts(i);return [i.number,i.type,i.customer.name,new Date(i.issuedAt).toLocaleDateString("de-DE",{timeZone:"Europe/Berlin"}),i.status,money(a.net),money(a.tax),money(a.gross)];})].map(row=>row.map(csvCell).join(";")).join("\r\n");
}
