import test from "node:test";
import assert from "node:assert/strict";
import {calculateDocument,parseDocumentDate,summarizeDocuments,monthlyDocuments,csvCell,documentCsv,BillingError} from "../lib/billing";
import {renderInvoicePdf} from "../lib/invoice-pdf";
import type {Invoice} from "../lib/workshop-types";
const line=(category:string,quantity:string,unitPrice:string)=>({category,description:"Lackpflege",quantity,unitPrice});
test("document totals round each position to cents, discount net, then calculate VAT",()=>{
 const r=calculateDocument([line("labor","1.5","19.99"),line("material","3","0.33")],"0.97","19");
 assert.equal(r.laborCost,29.99);assert.equal(r.partsCost,0.99);assert.equal(r.net,30.01);assert.equal(r.tax,5.7);assert.equal(r.total,35.71);
});
test("invalid line quantities, precision, excessive discount, VAT and line count fail",()=>{
 for(const bad of [[],[line("x","1","1")],[line("labor","0","1")],[line("labor","1","-1")],[line("labor","1","0.001")],[line("labor","1e3","1")],Array.from({length:51},()=>line("labor","1","1"))])assert.throws(()=>calculateDocument(bad,"0","19"),BillingError);
 assert.throws(()=>calculateDocument([line("labor","1","1")],"2","19"),BillingError);
 assert.throws(()=>calculateDocument([line("labor","1","1")],"0","101"),BillingError);
});
test("0 percent VAT uses the same net and gross without adding tax",()=>{
 const r=calculateDocument([line("labor","1","100")],"0","0");assert.equal(r.tax,0);assert.equal(r.total,100);
});
test("document dates reject overflow dates and accept optional or leap dates",()=>{
 assert.equal(parseDocumentDate("","Datum"),undefined);assert.equal(parseDocumentDate("2028-02-29","Datum"),"2028-02-29");assert.throws(()=>parseDocumentDate("2027-02-29","Datum"));assert.throws(()=>parseDocumentDate("23.12.2026","Datum"));
});
const invoice=(id:string,type:string,status:string,issuedAt="2026-12-23T09:00:00Z")=>({id,number:id,type,status,issuedAt,customer:{id:"a",name:"=HYPERLINK()",phone:"",whatsapp:"",gdprConsent:false,vehicles:[]},laborCost:100,partsCost:0,discount:0,vatRate:19,total:119,items:[]} as Invoice);
test("reports separate quotes and invoice totals, and do not assume partial payment amounts",()=>{
 const r=summarizeDocuments([invoice("a","Rechnung","BEZAHLT"),invoice("b","Rechnung","TEILZAHLUNG"),invoice("c","Angebot","BEZAHLT")]);
 assert.equal(r.gross,238);assert.equal(r.net,200);assert.equal(r.tax,38);assert.equal(r.paid,119);assert.equal(r.open,119);assert.equal(r.quoteValue,119);assert.equal(r.partialCount,1);
});
test("month buckets use Europe/Berlin at a year boundary",()=>{
 const d=monthlyDocuments([invoice("a","Rechnung","BEZAHLT","2026-12-31T23:15:00Z")],2,new Date("2027-01-01T12:00Z"));
 assert.equal(d[0].key,"2026-12");assert.equal(d[0].gross,0);assert.equal(d[1].key,"2027-01");assert.equal(d[1].gross,119);
});
test("CSV escapes quotes and neutralizes spreadsheet formulas",()=>{
 assert.equal(csvCell('a;"b"'),'"a;""b"""');assert.equal(csvCell("  =1+1"),'"\'  =1+1"');
 assert.ok(documentCsv([invoice("a","Rechnung","OFFEN")]).includes('"\'=HYPERLINK()"'));
});
test("PDF renders a multipage document with 50 lines and immutable position data",async()=>{
 const i=invoice("TEST-1","Rechnung","OFFEN");
 const lines=Array.from({length:50},(_,idx)=>({description:"Testposition "+(idx+1)+" "+ "Lackpflege ".repeat(18),quantity:1,unitPrice:2,amount:2}));
 const bytes=await renderInvoicePdf(i,{name:"Testkunde",address:"Teststraße 1"},{companyName:"F.E.K Autopflege"},{version:2,lines});
 assert.equal(bytes.subarray(0,5).toString(),"%PDF-");assert.ok(bytes.length>10000);
 assert.ok((bytes.toString("latin1").match(/\/Type \/Page\b/g)||[]).length>1);
});
test("monthly totals use cents, isolate quotes and honor both Berlin month boundaries",()=>{
 const docs=[
   {...invoice("a","Rechnung","BEZAHLT","2026-03-31T22:00:00Z"),laborCost:.1,total:.1},
   {...invoice("b","Rechnung","OFFEN","2026-04-30T21:59:59Z"),laborCost:.2,total:.2},
   invoice("c","Angebot","OFFEN","2026-04-30T21:59:59Z"),
   invoice("d","Rechnung","BEZAHLT","2026-04-30T22:00:00Z")
 ];
 const [m] = monthlyDocuments(docs,1,new Date("2026-04-05T00:00:00Z"));
 assert.equal(m.gross,.3);assert.equal(m.net,.3);assert.equal(m.paid,.1);assert.equal(m.open,.2);
 assert.equal(m.tax,0);assert.equal(m.quoteValue,119);assert.equal(m.bills,2);
});
