"use client";
import { germanCount } from "@/lib/german-count";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ClipboardList, PackageCheck, Plus, Truck, X } from "lucide-react";
import { currency } from "@/lib/format";
import type { PurchaseStatus } from "@/lib/purchasing";
import type { Part } from "./inventory";

type Supplier={id:string;name:string;email:string|null;phone:string|null;notes:string|null};
type Order={id:string;partId:string;partName:string;partSku:string;supplier:{name:string};quantity:number;receivedQuantity:number;unitCostCents:number;status:PurchaseStatus;expectedDate:string|null;notes:string|null};
const labels:Record<PurchaseStatus,string>={PLANNED:"Geplant",ORDERED:"Bestellt",PARTIAL:"Teillieferung",RECEIVED:"Erhalten",CANCELLED:"Storniert"};
export function PurchasingWorkspace({parts,onClose,onStockChanged}:{parts:Part[];onClose:()=>void;onStockChanged:()=>Promise<void>}){
 const [suppliers,setSuppliers]=useState<Supplier[]>([]);
 const [orders,setOrders]=useState<Order[]>([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [filter,setFilter]=useState<"open"|"all">("open");
 const [partId,setPartId]=useState("");
 const [price,setPrice]=useState("");
 const [amounts,setAmounts]=useState<Record<string,string>>({});
 const lock=useRef(false);
 const pending=useRef<{key:string;id:string}|null>(null);
 async function reload(){
  const response=await fetch("/api/purchasing",{cache:"no-store"});
  if(!response.ok)throw Error("Bestellungen konnten nicht geladen werden.");
  const data=await response.json();
  setSuppliers(data.suppliers);setOrders(data.orders);
 }
 useEffect(()=>{void reload().catch(e=>setError(e.message)).finally(()=>setLoading(false));},[]);
 async function mutate(payload:Record<string,string>,success:string,onSuccess?:()=>void,stock=false){
  if(lock.current)return;
  lock.current=true;setBusy(true);setError("");setNotice("");
  const key=JSON.stringify(payload);
  if(pending.current&&pending.current.key!==key){
   setError("Ein vorheriger Vorgang ist noch nicht bestätigt. Bitte denselben Vorgang erneut ausführen.");
   lock.current=false;setBusy(false);return;
  }
  if(!pending.current)pending.current={key,id:crypto.randomUUID()};
  try{
   const response=await fetch("/api/purchasing",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...payload,id:pending.current.id})});
   const result=await response.json();
   if(!response.ok){
    if(response.status>=400&&response.status<500&&response.status!==409)pending.current=null;
    if(response.status===409&&result.error&&!result.error.startsWith("Gleichzeitige"))pending.current=null;
    throw Error(result.error||"Speichern fehlgeschlagen.");
   }
   pending.current=null;setNotice(success);onSuccess?.();
   if(stock)await onStockChanged();
   try{await reload();}catch{setError("Gespeichert, aber die Ansicht konnte nicht aktualisiert werden. Bitte neu laden.");}
  }catch(e){setError(e instanceof Error?e.message:"Verbindung fehlgeschlagen. Bitte denselben Vorgang erneut ausführen.");}
  finally{lock.current=false;setBusy(false);}
 }
 function supplierSubmit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const form=e.currentTarget;
  const data=Object.fromEntries(new FormData(form)) as Record<string,string>;
  void mutate({action:"supplier",...data},"Lieferant gespeichert.",()=>form.reset());
 }
 function purchaseSubmit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const form=e.currentTarget;
  const data=Object.fromEntries(new FormData(form)) as Record<string,string>;
  void mutate({action:"purchase",...data},"Bestellung angelegt.",()=>{form.reset();setPartId("");setPrice("");});
 }
 const open=orders.filter(o=>["PLANNED","ORDERED","PARTIAL"].includes(o.status));
 return <section className="fek-stock-panel space-y-4 min-w-0">
 <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h2 className="text-xl font-black flex items-center gap-2"><Truck size={21}/> Bestellungen &amp; Lieferanten</h2><p className="text-sm text-steel">{germanCount(open.length, "offene Bestellung", "offene Bestellungen")} · {germanCount(suppliers.length, "Lieferant", "Lieferanten")}</p></div><button className="fek-action secondary" onClick={onClose} disabled={busy} aria-label="Bestellungen schließen"><X size={18}/></button></div>
 {error&&<p role="alert" className="text-sm font-bold text-red-600 break-words">{error}</p>}
 {notice&&<p role="status" className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{notice}</p>}
 {loading?<p role="status">Bestellungen werden geladen …</p>:<>
 <details className="rounded-lg border border-slate-400/30 p-3"><summary className="cursor-pointer font-bold">Lieferanten verwalten ({suppliers.length})</summary>
 <form onSubmit={supplierSubmit} className="mt-3 grid gap-3 sm:grid-cols-2">
 <label className="fek-form-label min-w-0">Firma / Lieferant<input name="name" required maxLength={160}/></label>
 <label className="fek-form-label min-w-0">Telefon<input name="phone" type="tel" maxLength={80}/></label>
 <label className="fek-form-label min-w-0">E-Mail<input name="email" type="email" maxLength={254}/></label>
 <label className="fek-form-label min-w-0">Notiz<input name="notes" maxLength={500}/></label>
 <button className="fek-action primary sm:col-span-2" disabled={busy}><Plus size={17}/> Lieferant hinzufügen</button>
 </form>
 <div className="mt-3 space-y-2">{suppliers.map(s=><div key={s.id} className="border-t border-slate-400/30 pt-2 break-words"><strong>{s.name}</strong>{s.phone&&<p className="text-sm text-steel">{s.phone}</p>}{s.email&&<p className="text-sm text-steel">{s.email}</p>}{s.notes&&<p className="text-sm text-steel">{s.notes}</p>}</div>)}</div>
 </details>
 <details className="rounded-lg border border-slate-400/30 p-3"><summary className="cursor-pointer font-bold">Neue Bestellung anlegen</summary>
 <form onSubmit={purchaseSubmit} className="mt-3 grid gap-3 sm:grid-cols-2">
 <label className="fek-form-label min-w-0">Artikel<select name="partId" required value={partId} onChange={e=>{setPartId(e.target.value);const p=parts.find(p=>p.id===e.target.value);setPrice(p?.purchasePrice?.toFixed(2)??"");}}><option value="">Bitte auswählen</option>{parts.map(p=><option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}</select></label>
 <label className="fek-form-label min-w-0">Lieferant<select name="supplierId" required><option value="">Bitte auswählen</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
 <label className="fek-form-label min-w-0">Menge<input name="quantity" type="number" min={1} max={1000000} step={1} required defaultValue="1"/></label>
 <label className="fek-form-label min-w-0">EK pro Stück (€)<input name="price" inputMode="decimal" required value={price} onChange={e=>setPrice(e.target.value)}/></label>
 <label className="fek-form-label min-w-0">Erwartete Lieferung<input name="expectedDate" type="date"/></label>
 <label className="fek-form-label min-w-0">Notiz<input name="notes" maxLength={500}/></label>
 <button className="fek-action primary sm:col-span-2" disabled={busy||!suppliers.length||!parts.length}><Plus size={17}/> Bestellung speichern</button>
 {(!suppliers.length||!parts.length)&&<p className="text-sm text-steel sm:col-span-2">Zuerst einen Lieferanten und einen Lagerartikel anlegen.</p>}
 <p className="text-xs text-steel sm:col-span-2">Interne Bestellung – kein automatischer Versand an den Lieferanten.</p>
 </form></details>
 <div className="flex flex-wrap gap-2"><button className={"fek-action "+(filter==="open"?"primary":"secondary")} onClick={()=>setFilter("open")}>Offen ({open.length})</button><button className={"fek-action "+(filter==="all"?"primary":"secondary")} onClick={()=>setFilter("all")}>Alle ({orders.length})</button></div>
 {(filter==="open"?open:orders).map(o=>{
 const remaining=o.quantity-o.receivedQuantity;
 return <article key={o.id} className="rounded-lg border border-slate-400/30 p-3 space-y-3 min-w-0">
 <div className="flex flex-wrap justify-between items-start gap-2"><div className="min-w-0"><h3 className="font-black break-words">{o.partName}</h3><span className="text-xs text-steel break-all">{o.partSku}</span><p className="text-sm text-steel break-words">{o.supplier.name}</p></div><span className="rounded bg-slate-400/15 px-2 py-1 text-xs font-bold">{labels[o.status]}</span></div>
 <div className="grid grid-cols-2 gap-2 text-sm"><div>Bestellt <strong>{o.quantity} Stk.</strong></div><div>Erhalten <strong>{o.receivedQuantity} Stk.</strong></div><div>EK gesamt <strong>{currency.format(o.unitCostCents*o.quantity/100)}</strong></div><div>Lieferung <strong>{o.expectedDate?o.expectedDate.split("-").reverse().join("."):"–"}</strong></div></div>
 {o.notes&&<p className="text-sm text-steel break-words">{o.notes}</p>}
 {o.status==="PLANNED"&&<button className="fek-action primary w-full" disabled={busy} onClick={()=>void mutate({action:"status",orderId:o.id,status:"ORDERED"},"Als bestellt markiert.")}><ClipboardList size={17}/> Bestellt markieren</button>}
 {["ORDERED","PARTIAL"].includes(o.status)&&<form onSubmit={e=>{e.preventDefault();void mutate({action:"receive",orderId:o.id,quantity:amounts[o.id]||String(remaining)},"Wareneingang gebucht. Lagerbestand erhöht.",()=>setAmounts(a=>{const next={...a};delete next[o.id];return next;}),true);}} className="flex flex-wrap items-end gap-2"><label className="fek-form-label flex-1 min-w-[100px]">Wareneingang (max. {remaining})<input type="number" min={1} max={remaining} step={1} required value={amounts[o.id]??String(remaining)} onChange={e=>setAmounts(a=>({...a,[o.id]:e.target.value}))}/></label><button className="fek-action primary flex-1" disabled={busy}><PackageCheck size={17}/> Buchen</button></form>}
 {["PLANNED","ORDERED","PARTIAL"].includes(o.status)&&<button className="fek-action secondary w-full" disabled={busy} onClick={()=>{if(window.confirm("Offene Bestellmenge stornieren? Bereits gebuchte Ware bleibt im Lager."))void mutate({action:"status",orderId:o.id,status:"CANCELLED"},"Offene Bestellmenge storniert.");}}>Offene Menge stornieren</button>}
 </article>;
 })}
 {(filter==="open"?open:orders).length===0&&<p className="text-sm text-steel">Keine {filter==="open"?"offenen ":""}Bestellungen.</p>}
 </>}
 </section>;
}
