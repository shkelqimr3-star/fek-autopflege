"use client";
import { useMemo, useState } from "react";
import { Download, Package, ShoppingCart, ClipboardList, X } from "lucide-react";
import { currency, formatDate, number } from "@/lib/format";
import { materialUsage, stockSuggestions } from "@/lib/workshop-insights";
import type { Part } from "./inventory";
import type { WorkOrder } from "@/lib/workshop-types";

const safe=(value:unknown)=>'"'+String(value??"").replace(/^[\s]*[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';
const fmt=(value:number)=>number.format(value);

export function PurchasingPlanner({parts,onClose}:{parts:Part[];onClose:()=>void}){
  const suggestions=useMemo(()=>stockSuggestions(parts),[parts]);
  const [overrides,setOverrides]=useState<Record<string,string>>({});
  // A proposal, not a supplier order; it never changes the inventory.
  const rows=suggestions.map(s=>({...s,orderQty:overrides[s.part.id]??String(s.quantity)}));
  const valid=rows.every(r=>/^\d+$/.test(r.orderQty)&&Number.isSafeInteger(Number(r.orderQty))&&Number(r.orderQty)<=1000000);
  const total=valid&&rows.every(r=>r.part.purchasePrice!==undefined)?rows.reduce((sum,r)=>sum+Number(r.orderQty)*(r.part.purchasePrice??0),0):null;
  const exportList=()=>{
    if(!valid)return;
    const rowsToSend=rows.filter(r=>Number(r.orderQty)>0);
    if(!rowsToSend.length)return;
    const csvRows=[["Artikel","Artikelnummer","Aktueller Bestand","Mindestbestand","Bestellmenge"],...rowsToSend.map(r=>[r.part.name,r.part.sku,r.part.quantity,r.part.lowStockAt,r.orderQty])];
    const url=URL.createObjectURL(new Blob(["\uFEFF"+csvRows.map(row=>row.map(safe).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="FEK-Bestellvorschlag.csv";a.click();URL.revokeObjectURL(url);
  };
  return <section className="fek-stock-panel">
    <div className="fek-stock-toolbar"><div><h2 className="flex items-center gap-2 text-xl font-black"><ShoppingCart size={21}/> Bestellvorschlag</h2><p className="text-sm text-steel">Artikel am oder unter dem Mindestbestand. Mengen lassen sich anpassen.</p></div><button className="fek-action secondary" onClick={onClose}><X size={16}/> Schließen</button></div>
    {rows.length?<>
      {rows.map(r=><div key={r.part.id} className="fek-purchase-row">
        <div className="min-w-0"><strong className="block break-words">{r.part.name}</strong><span className="text-xs text-steel break-all">{r.part.sku}</span></div>
        <div><p className="text-xs text-steel">Bestand / Min.</p><strong>{fmt(r.part.quantity)} / {fmt(r.part.lowStockAt)}</strong></div>
        <div><p className="text-xs text-steel">Vorschlag</p><strong>{fmt(r.quantity)} Stk.</strong></div>
        <label className="fek-form-label">Bestellmenge<input aria-label={"Bestellmenge "+r.part.name} type="number" min={0} max={1000000} step={1} value={r.orderQty} onChange={e=>setOverrides(o=>({...o,[r.part.id]:e.target.value}))}/></label>
      </div>)}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-steel">Geschätzter Einkaufswert</p><strong className="text-xl">{total!==null?currency.format(total):"–"}</strong></div><button className="fek-action primary" disabled={!valid||!rows.some(r=>Number(r.orderQty)>0)} onClick={exportList}><Download size={18}/> Bestellliste CSV</button></div>
      {!valid&&<p role="alert" className="mt-2 text-sm text-red-600">Bitte gültige ganze Mengen eingeben.</p>}
      <p className="mt-3 text-xs text-steel">Zielbestand: mindestens ein Stück, in der Regel doppelter Mindestbestand. Diese Liste löst keine Bestellung oder Lagerbuchung aus.</p>
    </>:<div className="fek-stock-empty"><Package size={32}/><strong>Kein Nachbestellbedarf</strong><p className="text-sm text-steel">Alle erfassten Artikel liegen über ihrem Mindestbestand.</p></div>}
  </section>;
}
export function ArticleUsage({part,orders,onClose}:{part:Part;orders:WorkOrder[];onClose:()=>void}){
 const usage=materialUsage(part.id,orders);
 const total=usage.reduce((sum,u)=>sum+u.quantity,0);
 return <section className="fek-stock-panel">
  <div className="fek-stock-toolbar"><div><h2 className="text-xl font-black break-words">{part.name}</h2><p className="text-sm text-steel break-all">{part.sku} · Artikelakte</p></div><button aria-label="Artikelakte schließen" className="fek-action secondary" onClick={onClose}><X size={16}/> Schließen</button></div>
  <div className="grid gap-3 grid-cols-2 sm:grid-cols-3">
    <div className="fek-due-card"><span className="text-xs text-steel">Aktueller Bestand</span><strong className="text-xl">{fmt(part.quantity)} Stk.</strong></div>
    <div className="fek-due-card"><span className="text-xs text-steel">Gebuchte Auftragsmenge</span><strong className="text-xl">{fmt(total)} Stk.</strong></div>
    <div className="fek-due-card"><span className="text-xs text-steel">Aufträge mit Artikel</span><strong className="text-xl">{fmt(usage.length)}</strong></div>
  </div>
  <div className="mt-4 rounded-lg border border-slate-200 p-3 dark:border-white/10">
    <h3 className="font-black">Katalogdaten</h3>
    <dl className="mt-2 grid gap-2 grid-cols-1 sm:grid-cols-2 text-sm">{([["Hersteller",part.manufacturer],["EAN / GTIN",part.ean],["OE-Nummer",part.oeNumber],["Hersteller-Artikelnummer",part.manufacturerNumber]] as const).map(([label,value])=><div key={label} className="min-w-0"><dt className="text-xs text-steel">{label}</dt><dd className="break-all font-semibold">{value||"Nicht erfasst"}</dd></div>)}</dl>
    <p className="mt-2 text-xs text-steel">Fahrzeugkompatibilität: noch nicht geprüft.</p>
  </div>
  <h3 className="mt-5 flex items-center gap-2 font-black"><ClipboardList size={18}/> Erfasster Materialverbrauch</h3>
  {usage.length?<div className="mt-2 divide-y divide-slate-200 dark:divide-white/10">
   {usage.map(({order,quantity})=><article key={order.id} className="flex flex-wrap justify-between gap-2 py-3"><div className="min-w-0"><strong className="break-words">{order.number} · {order.vehicle.licensePlate}</strong><p className="text-sm text-steel">{order.completedAt&&Number.isFinite(Date.parse(order.completedAt))?formatDate(order.completedAt):order.createdAt&&Number.isFinite(Date.parse(order.createdAt))?formatDate(order.createdAt):"Datum nicht erfasst"} · {order.status.replaceAll("_"," ")}</p></div><strong>{fmt(quantity)} Stk.</strong></article>)}
  </div>:<p className="mt-3 text-sm text-steel">Noch keine Materialpositionen für diesen Artikel.</p>}
  <p className="mt-3 text-xs text-steel">Zeigt die aktuell gespeicherten Auftragspositionen, nicht die vollständige Lagerbewegungshistorie.</p>
 </section>;
}
