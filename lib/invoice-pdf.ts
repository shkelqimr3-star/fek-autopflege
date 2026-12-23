import PDFDocument from "pdfkit";
import {currency} from "./format";
import {invoiceAmounts} from "./billing";
type PdfInvoice={
 number:string;type:string;issuedAt:Date|string;laborCost:number;partsCost:number;discount:number;vatRate:number;total:number;
 items:{description:string;quantity:number;unitPrice:number}[];
 workOrder?:{id?:string;vehicle?:{licensePlate:string;brand:string;model:string}|null}|null;
};
type Recipient={name:string;address?:string|null;email?:string|null};
type Company={companyName?:string|null;address?:string|null;phone?:string|null;email?:string|null;taxNumber?:string|null};
type DocumentDetails={version?:number;serviceDate?:string|null;validUntil?:string|null;lines?:{description:string;quantity:number;unitPrice:number;amount:number}[]};
const date=(v:Date|string)=>new Date(v).toLocaleDateString("de-DE",{timeZone:"Europe/Berlin"});
const amount=currency.format;
const dark="#101820",muted="#536171";
export function renderInvoicePdf(invoice:PdfInvoice,recipient:Recipient,company:Company,details?:DocumentDetails):Promise<Buffer>{
 return new Promise((resolve,reject)=>{
  const doc=new PDFDocument({size:"A4",margin:45,bufferPages:true,info:{Title:invoice.type+" "+invoice.number,Author:company.companyName||"F.E.K Autopflege"}});
  const chunks:Buffer[]=[];doc.on("data",c=>chunks.push(c));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject);
  const W=505,right=550,bottom=755;
  const title=invoice.type+" "+invoice.number;
  const brand=company.companyName||"F.E.K Autopflege";
  let y=0;
  function header(first:boolean){
    doc.rect(0,0,595,88).fill(dark);
    doc.font("Helvetica-Bold").fontSize(21).fillColor("#fff").text(brand,45,24,{width:500});
    doc.font("Helvetica").fontSize(11).fillColor("#ddd").text(title,45,57,{width:500});
    y=110;
    if(!first){doc.fontSize(10).fillColor(muted).text("Fortsetzung",45,y);y+=24;}
  }
  function page(){doc.addPage();header(false);}
  function check(h:number){if(y+h>bottom)page();}
  function para(text:string,x:number,top:number,w:number,bold=false){
   doc.font(bold?"Helvetica-Bold":"Helvetica").fontSize(10).fillColor(dark).text(text,x,top,{width:w});
   return doc.y;
  }
  function tableHeader(){check(35);doc.rect(45,y,W,24).fill("#edf0f3");doc.font("Helvetica-Bold").fontSize(10).fillColor(dark).text("Leistung / Material",53,y+7,{width:240});doc.text("Menge",302,y+7,{width:55,align:"right"});doc.text("Einzel netto",365,y+7,{width:85,align:"right"});doc.text("Netto",460,y+7,{width:82,align:"right"});y+=30;}
  header(true);
  let l=para(brand,45,y,242,true);
  for(const s of [company.address,company.phone?"Tel. "+company.phone:"",company.email,company.taxNumber?"Steuernummer: "+company.taxNumber:""].filter(Boolean))l=para(String(s),45,l+4,242);
  let r=para("Rechnungsempfänger / Kunde",315,y,235,true);
  r=para(recipient.name,315,r+5,235,true);
  for(const s of [recipient.address,recipient.email].filter(Boolean))r=para(String(s),315,r+4,235);
  y=Math.max(l,r)+22;
  check(80);y=para("Belegdatum: "+date(invoice.issuedAt),45,y,W)+5;
  if(details?.serviceDate)y=para("Leistungsdatum: "+date(details.serviceDate+"T12:00:00Z"),45,y,W)+5;
  if(details?.validUntil)y=para((invoice.type==="Rechnung"?"Zahlungsziel: ":"Gültig bis: ")+date(details.validUntil+"T12:00:00Z"),45,y,W)+5;
  if(invoice.workOrder?.vehicle&&details?.version!==2){
   const v=invoice.workOrder.vehicle;y=para("Fahrzeug: "+v.licensePlate+" · "+v.brand+" "+v.model,45,y,W)+5;
  }
  y+=15;
  const modern=details?.version===2&&Array.isArray(details.lines);
  const rows=modern?details!.lines!:invoice.items.map(p=>({...p,amount:Math.round(p.quantity*p.unitPrice*100)/100}));
  if(rows.length)tableHeader();
  for(const p of rows){
    doc.font("Helvetica").fontSize(10);
    // Legacy records may contain unbounded prose; split long descriptions across rows/pages.
    const fragments=p.description.match(/[\s\S]{1,240}/g)||[""];
    for(let n=0;n<fragments.length;n++){
      const label=fragments[n];const h=Math.max(24,doc.heightOfString(label,{width:240})+12);
      if(y+h>bottom){page();tableHeader();}
      doc.font("Helvetica").fontSize(10).fillColor(dark).text(label,53,y+4,{width:240});
      if(n===0){doc.text(String(p.quantity).replace(".",","),302,y+4,{width:55,align:"right"});doc.text(amount(p.unitPrice),365,y+4,{width:85,align:"right"});doc.text(amount(p.amount),460,y+4,{width:82,align:"right"});}
      y+=h;doc.moveTo(45,y).lineTo(right,y).strokeColor("#e2e6ea").stroke();
    }
  }
  y+=18;
  const a=invoiceAmounts(invoice);
  if(!modern&&Math.abs(rows.reduce((n,p)=>n+p.amount,0)-(invoice.laborCost+invoice.partsCost))>0.005){
   check(40);doc.font("Helvetica").fontSize(9).fillColor(muted).text("Archivbeleg: Die historischen Einzelpositionen können von der gespeicherten Kostenaufstellung abweichen. Maßgeblich sind die gespeicherten Belegbeträge.",45,y,{width:W});y=doc.y+12;
  }
  check(170);
  for(const [label,value] of [["Arbeitslohn",invoice.laborCost],["Material",invoice.partsCost],["Rabatt",-invoice.discount],["Netto",a.net],["MwSt. "+invoice.vatRate+" %",a.tax]] as [string,number][]){
   doc.font("Helvetica").fontSize(10).fillColor(dark).text(label,295,y,{width:145});doc.font("Helvetica-Bold").text(amount(value),440,y,{width:110,align:"right"});y+=19;
  }
  doc.roundedRect(285,y+4,265,38,5).fill(dark);
  doc.font("Helvetica-Bold").fontSize(13).fillColor("#fff").text("Gesamtbetrag",295,y+16,{width:140});doc.text(amount(a.gross),435,y+16,{width:105,align:"right"});
  const pages=doc.bufferedPageRange();
  for(let i=0;i<pages.count;i++){doc.switchToPage(i);doc.font("Helvetica").fontSize(9).fillColor(muted).text(brand+"  ·  "+invoice.number,45,782,{width:390,lineBreak:false});doc.text((i+1)+" / "+pages.count,465,782,{width:85,align:"right",lineBreak:false});}
  doc.end();
 });
}
