"use client";
import { germanCount } from "@/lib/german-count";
import {useMemo,useState} from "react";
import {Download} from "lucide-react";
import type {AppData} from "@/lib/workshop-types";
import {berlinMonth,isPaid,monthlyDocuments,summarizeDocuments} from "@/lib/billing";
import {currency} from "@/lib/format";
import {downloadDocuments} from "./billing-workspace";
import {workflowLabels} from "@/lib/workshop-workflow";
const money=currency.format;
export function FinancialReports({data}:{data:AppData}){
 const [period,setPeriod]=useState(6);
 const month = berlinMonth(new Date());
 const {months, documents, summary, all} = useMemo(() => {
   const months=monthlyDocuments(data.invoices,period,new Date(month+"-01T12:00:00Z"));
   const keys=new Set(months.map(m=>m.key));
   const documents=data.invoices.filter(i=>keys.has(berlinMonth(i.issuedAt)));
   return {months,documents,summary:summarizeDocuments(documents),all:summarizeDocuments(data.invoices)};
 }, [period,month,data.invoices]);
 const max=Math.max(1,...months.map(m=>m.gross));
 const stockValue=data.parts.reduce((n,p)=>n+p.quantity*(p.purchasePrice??0),0);
 const partsMargin=data.parts.reduce((n,p)=>n+(p.sellingPrice-(p.purchasePrice??0))*p.quantity,0);
 const {used,counts} = useMemo(() => {
   const quantities=new Map<string,number>(), counts=new Map<string,number>();
   for (const order of data.workOrders) {
     counts.set(order.status,(counts.get(order.status)??0)+1);
     for(const part of order.parts) quantities.set(part.name,(quantities.get(part.name)??0)+part.quantity);
   }
   return {used:Array.from(quantities).sort((a,b)=>b[1]-a[1]).slice(0,5),counts};
 },[data.workOrders]);
 const ranks = useMemo(() => {
   const customers=new Map<string,{name:string;value:number}>();
   for(const i of documents) {
     if (!isPaid(i)) continue;
     const v=customers.get(i.customer.id)??{name:i.customer.name,value:0};
     v.value+=Math.round(i.total*100);
     customers.set(i.customer.id,v);
   }
   return Array.from(customers.values()).sort((a,b)=>b.value-a.value).slice(0,5);
 },[documents]);
 return <div className="space-y-4">
 <section className="fek-stock-panel"><div className="fek-stock-toolbar"><div><h2 className="text-xl font-black">Finanzübersicht</h2><p className="text-sm text-steel">Nach Belegdatum · {months[0].label} – {months[months.length-1].label}</p></div><div className="flex flex-wrap gap-2"><select className="fek-action secondary" aria-label="Zeitraum" value={period} onChange={e=>setPeriod(Number(e.target.value))}><option value={3}>3 Monate</option><option value={6}>6 Monate</option><option value={12}>12 Monate</option></select><button className="fek-action secondary" onClick={()=>downloadDocuments(documents)}><Download size={16}/> CSV exportieren</button></div></div>
 <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mt-4">{[["Fakturierte Rechnungen brutto",money(summary.gross)],["Fakturierte Rechnungen netto",money(summary.net)],["Ausgewiesene MwSt.",money(summary.tax)],["Bezahlte Rechnungen brutto",money(summary.paid)]].map(([l,v])=><div key={l} className="fek-due-card"><span className="text-sm text-steel">{l}</span><strong className="text-xl break-words">{v}</strong></div>)}</div>
 <p className="text-xs text-steel mt-3">Bezahlte Belege werden ihrem Ausstellungsmonat zugeordnet. Keine Auswertung des tatsächlichen Zahlungseingangs oder Gewinns.</p></section>
 <section className="fek-stock-panel"><h2 className="text-xl font-black">Monatsvergleich</h2><div className="flex flex-wrap gap-4 text-xs font-bold mt-3"><span>■ Fakturiert</span><span className="text-emerald-700 dark:text-emerald-300">■ Davon bezahlt</span></div><div className="mt-4 space-y-3">{months.map(m=><div key={m.key} className="fek-finance-month"><strong>{m.label}</strong><div className="fek-finance-bars"><div style={{width:100*m.gross/max+"%"}}/><div style={{width:100*m.paid/max+"%"}}/></div><div className="text-right text-sm"><strong>{money(m.gross)}</strong><p className="text-emerald-700 dark:text-emerald-300">{money(m.paid)}</p></div></div>)}</div></section>
 <div className="grid gap-3 xl:grid-cols-2"><section className="fek-stock-panel"><h2 className="text-lg font-black">Offene Rechnungen · gesamt</h2><p className="text-2xl font-black mt-3">{money(all.open)}</p><p className="text-sm text-steel">{germanCount(all.openCount, "offener Beleg", "offene Belege")} · {all.partialCount} mit Teilzahlungsstatus</p><p className="text-xs text-steel mt-2">Gesamtwerte, keine Restbeträge. Teilzahlungen werden nicht betragsmäßig erfasst.</p></section><section className="fek-stock-panel"><h2 className="text-lg font-black">Angebote · Zeitraum</h2><p className="text-2xl font-black mt-3">{money(summary.quoteValue)}</p><p className="text-sm text-steel">{germanCount(summary.quotes, "Angebot", "Angebote")} · nicht in Rechnungswerten enthalten</p></section>
 <section className="fek-stock-panel"><h2 className="text-lg font-black">Kunden · bezahlte Rechnungen</h2>{ranks.map((r,i)=><div className="fek-workflow-row" key={i}><span className="break-words">{r.name}</span><strong>{money(r.value/100)}</strong></div>)}{!ranks.length&&<p className="text-sm text-steel mt-3">Keine bezahlten Rechnungen im Zeitraum.</p>}</section>
 <section className="fek-stock-panel"><h2 className="text-lg font-black">Lager · aktuell</h2><div className="fek-workflow-row"><span>Lagerwert (Einkauf)</span><strong>{money(stockValue)}</strong></div><div className="fek-workflow-row"><span>Potenzielle Lager-Marge</span><strong>{money(partsMargin)}</strong></div><p className="text-xs text-steel">Nicht realisierte Marge; kein Gewinn.</p></section>
 <section className="fek-stock-panel"><h2 className="text-lg font-black">Auftragsstatus · gesamt</h2>{Object.keys(workflowLabels).slice(0,8).map(st=><div className="fek-workflow-row" key={st}><span>{workflowLabels[st]}</span><strong>{counts.get(st)??0}</strong></div>)}</section>
 <section className="fek-stock-panel"><h2 className="text-lg font-black">Materialverbrauch · gesamt</h2>{used.map(([n,v])=><div className="fek-workflow-row" key={n}><span>{n}</span><strong>{v} Stk.</strong></div>)}{!used.length&&<p className="text-sm text-steel mt-3">Keine Materialbuchungen.</p>}</section></div></div>;
}
