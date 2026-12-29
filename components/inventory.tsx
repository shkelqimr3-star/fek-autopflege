"use client";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Download, Package, Plus, Search, Pencil, X, Trash2, ScanLine, ShoppingCart, ClipboardList } from "lucide-react";
import { currency, number } from "@/lib/format";
import { resolveInventoryCode } from "@/lib/inventory-barcode";
import { partSearchText, type PartCatalogFields } from "@/lib/part-catalogue";
import { InventoryBarcodeScanner } from "./inventory-barcode-scanner";
import { PurchasingWorkspace } from "./purchasing-workspace";
import { PurchasingPlanner, ArticleUsage } from "./inventory-planning";
import { PartFitmentLookup } from "./part-fitment-lookup";
import type { WorkOrder, Vehicle } from "@/lib/workshop-types";

export type Part = PartCatalogFields & {id:string;name:string;sku:string;quantity:number;purchasePrice?:number;sellingPrice:number;lowStockAt:number};
type Mode = "edit" | "in" | "out";
type Filter = "all" | "low" | "empty" | "available";
const fmt=(n:number)=>number.format(n);
const safeCsv=(value:unknown)=>'"'+String(value??"").replace(/^[\s]*[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';
export function Inventory({initialPartId,parts,orders,vehicles=[],onCreate,onDelete,onUpdate,canDelete,onRefresh}:{initialPartId?:string|null;parts:Part[];orders:WorkOrder[];vehicles?:Vehicle[];onCreate:(sku?:string)=>void;onDelete:(id:string)=>void;onUpdate:(id:string,values:Record<string,string>)=>Promise<void>;canDelete:boolean;onRefresh:()=>Promise<void>}){
 const [query,setQuery]=useState("");
 const [fitment,setFitment]=useState(false);
 const [fitmentVehicleId,setFitmentVehicleId]=useState("");
 const fitmentVehicle=vehicles.find(v=>v.id===fitmentVehicleId);
 const [planner,setPlanner]=useState(false);
 const [purchases,setPurchases]=useState(false);
 const [selectedId,setSelectedId]=useState<string|null>(initialPartId??null);
 const [scanner,setScanner]=useState(false);
 const [scanCode,setScanCode]=useState("");
 const [scanError,setScanError]=useState("");
 const [unknownCode,setUnknownCode]=useState("");
 const [scanNotice,setScanNotice]=useState("");
 const scanRef=useRef<HTMLInputElement>(null);
 const selected=parts.find(p=>p.id===selectedId);
 const lookupCode=(raw:string)=>{
  const result=resolveInventoryCode(parts,raw);
  setScanCode(result.code);setScanError("");setUnknownCode("");setScanNotice("");setSelectedId(null);
  if(result.status==="invalid"){setScanError("Kein gültiger Artikelcode. Bitte prüfen.");return;}
  if(result.status==="ambiguous"){setQuery(result.code);setFilter("all");setScanError("Mehrere Artikel passen zu diesem Code. Bitte passenden Artikel unten auswählen.");return;}
  if(result.status==="missing"){setScanError("Kein Artikel mit diesem Code im Lager.");setUnknownCode(result.code);return;}
  setSelectedId(result.part.id);setQuery(result.part.sku);setFilter("all");setPlanner(false);
  setScanNotice("Gefunden: "+result.part.name+" · "+fmt(result.part.quantity)+" Stk.");
 };
 const scan=(e:FormEvent)=>{e.preventDefault();lookupCode(scanCode);};

 const [filter,setFilter]=useState<Filter>("all");
 const [sort,setSort]=useState("name");
 const [dialog,setDialog]=useState<{part:Part;mode:Mode}|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const low=parts.filter(p=>p.quantity>0&&p.quantity<=p.lowStockAt).length;
 const empty=parts.filter(p=>p.quantity<=0).length;
 const stock=parts.reduce((s,p)=>s+p.quantity,0);
 const pricesVisible=canDelete&&parts.every(p=>p.purchasePrice!==undefined);
 const value=parts.reduce((s,p)=>s+p.quantity*(p.purchasePrice??0),0);
 const visible=useMemo(()=>parts.filter(p=>partSearchText(p).includes(query.trim().toLowerCase())&&(filter==="all"||(filter==="low"&&p.quantity>0&&p.quantity<=p.lowStockAt)||(filter==="empty"&&p.quantity<=0)||(filter==="available"&&p.quantity>p.lowStockAt))).sort((a,b)=>sort==="stock"?a.quantity-b.quantity:sort==="value"?b.quantity*(b.purchasePrice??0)-a.quantity*(a.purchasePrice??0):a.name.localeCompare(b.name,"de")),[parts,query,filter,sort]);
 const exportCsv=()=>{
 const rows=[["Artikel","Artikelnummer (SKU)","EAN / GTIN","OE-Nummer","Hersteller-Artikelnummer","Hersteller","Bestand","Mindestbestand",...(pricesVisible?["Einkaufspreis EUR"]:[]),"Verkaufspreis EUR"],...visible.map(p=>[p.name,p.sku,p.ean,p.oeNumber,p.manufacturerNumber,p.manufacturer,p.quantity,p.lowStockAt,...(pricesVisible?[p.purchasePrice!.toFixed(2).replace(".",",")]:[]),p.sellingPrice.toFixed(2).replace(".",",")])];
 const url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.map(safeCsv).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download="FEK-Lager.csv";a.click();URL.revokeObjectURL(url);
 };
 const open=(part:Part,mode:Mode)=>{setDialog({part,mode});setError("");setNotice("")};
 const submit=async(e:FormEvent<HTMLFormElement>)=>{
 e.preventDefault();if(!dialog||busy)return;setBusy(true);setError("");
 const values=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>;
 if(dialog.mode!=="edit"){values.delta=String((dialog.mode==="out"?-1:1)*Number(values.amount));delete values.amount;}
 try{await onUpdate(dialog.part.id,values);setNotice(dialog.mode==="edit"?"Artikel aktualisiert.":"Bestand erfolgreich gebucht.");setDialog(null)}catch(e){setError(e instanceof Error?e.message:"Speichern fehlgeschlagen.")}finally{setBusy(false)}
 };
 return <div className="space-y-4">
 <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
 {([{label:"Artikel",value:fmt(parts.length),sub:fmt(stock)+" Einheiten",icon:Package},{label:"Lagerwert (EK)",value:pricesVisible?currency.format(value):"–",sub:pricesVisible?"Aktueller Bestand":"Nur Admin",icon:Package},{label:"Niedriger Bestand",value:fmt(low),sub:"Nachbestellen",icon:AlertTriangle},{label:"Nicht verfügbar",value:fmt(empty),sub:"Bestand 0",icon:AlertTriangle}]).map(({label,value,sub,icon:Icon})=><div key={label} className="fek-stock-stat"><div className="flex items-center justify-between gap-1"><span>{label}</span><Icon size={17}/></div><strong>{value}</strong><small>{sub}</small></div>)}
 </div>
 <div className="flex flex-wrap gap-2">
 <button className="fek-action secondary flex-1 sm:flex-none" type="button" onClick={()=>{setFitment(v=>!v);setPurchases(false);setPlanner(false);setScanner(false);setSelectedId(null);}} aria-expanded={fitment}><Search size={18}/> Teileabgleich</button>
 <button className="fek-action secondary flex-1 sm:flex-none" onClick={()=>{setPlanner(v=>!v);setPurchases(false);setSelectedId(null)}} aria-expanded={planner}><ShoppingCart size={18}/> Bestellvorschlag ({low+empty})</button>
 <button className="fek-action secondary flex-1 sm:flex-none" onClick={()=>{setScanner(v=>!v);setPurchases(false);setScanError("");setUnknownCode("");setScanNotice("")}} aria-expanded={scanner}><ScanLine size={18}/> Barcode / Artikelnummer scannen</button>
 {canDelete&&<button className="fek-action secondary flex-1 sm:flex-none" onClick={()=>{setPurchases(v=>!v);setPlanner(false);setScanner(false);setSelectedId(null)}} aria-expanded={purchases}><ClipboardList size={18}/> Bestellungen &amp; Lieferanten</button>}
 </div>
 {fitment&&<section className="fek-stock-panel min-w-0"><label className="fek-form-label">Fahrzeug auswählen<select className="fek-edit-input" value={fitmentVehicleId} onChange={e=>setFitmentVehicleId(e.target.value)}><option value="">Bitte auswählen</option>{vehicles.map(v=><option key={v.id} value={v.id}>{v.brand} {v.model} · {v.licensePlate.startsWith("ANFRAGE-")?"Kennzeichen offen":v.licensePlate}</option>)}</select></label>{fitmentVehicle&&<PartFitmentLookup key={fitmentVehicle.id} vehicle={fitmentVehicle} parts={parts} orders={orders} onSelectPart={id=>{setSelectedId(id);setPlanner(false);}} selectLabel="Artikelakte öffnen"/>}</section>}
 {purchases&&canDelete&&<PurchasingWorkspace parts={parts} onClose={()=>setPurchases(false)} onStockChanged={onRefresh}/>}
 {scanner&&<form className="fek-stock-panel" onSubmit={scan}>
 <div className="flex flex-wrap items-end gap-2"><label className="fek-form-label flex-1 min-w-[180px]">Artikelnummer / Barcode<input ref={scanRef} aria-label="Artikelnummer oder Barcode" value={scanCode} onChange={e=>{setScanCode(e.target.value);setScanError("");setUnknownCode("");setScanNotice("")}} placeholder="Barcode oder Artikelnummer" maxLength={128} autoComplete="off" autoCapitalize="none" spellCheck={false}/></label><button className="fek-action primary" type="submit"><Search size={16}/> Suchen</button><button type="button" className="fek-action secondary" aria-label="Scanner schließen" onClick={()=>setScanner(false)}><X size={17}/></button></div>
 <InventoryBarcodeScanner onDetected={lookupCode}/>
 <p className="mt-2 text-xs text-steel">Auch USB-/Bluetooth-Scanner und manuelle Eingabe möglich. Gesucht wird in SKU, EAN, OE-Nummer und Hersteller-Artikelnummer. Bei mehreren Treffern bitte den richtigen Artikel auswählen.</p>
 {scanNotice&&<p role="status" className="mt-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">{scanNotice}</p>}
 {unknownCode&&canDelete&&<button type="button" className="fek-action secondary mt-2 w-full" onClick={()=>{setScanner(false);onCreate(unknownCode)}}><Plus size={17}/> Artikel mit diesem Code anlegen</button>}
 {scanError&&<p role="alert" className="text-sm text-red-600 font-bold mt-2">{scanError}</p>}
 </form>}
 {planner&&<PurchasingPlanner parts={parts} onClose={()=>setPlanner(false)}/>}
 {selected&&<ArticleUsage part={selected} orders={orders} onClose={()=>setSelectedId(null)}/>}
 <section className="fek-stock-panel">
 <div className="fek-stock-toolbar"><div><h2 className="text-xl font-black tracking-tight">Artikelverwaltung</h2><p className="text-sm text-steel">Ersatzteile, Politur und Verbrauchsmaterial</p></div><div className="flex flex-wrap gap-2"><button onClick={exportCsv} disabled={!visible.length} className="fek-action secondary"><Download size={17}/> CSV</button>{canDelete&&<button onClick={()=>onCreate()} className="fek-action primary"><Plus size={19}/> Artikel anlegen</button>}</div></div>
 <div className="fek-stock-filters"><label className="fek-stock-search"><Search size={18}/><input aria-label="Artikel suchen" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Artikel, EAN, OE-Nr. oder Hersteller suchen"/></label><select aria-label="Sortierung" value={sort} onChange={e=>setSort(e.target.value)}><option value="name">Name A–Z</option><option value="stock">Bestand aufsteigend</option>{pricesVisible&&<option value="value">Lagerwert absteigend</option>}</select></div>
 <div className="fek-stock-tabs" role="group" aria-label="Bestand filtern">{([["all","Alle",parts.length],["low","Niedrig",low],["empty","Leer",empty],["available","Verfügbar",parts.length-low-empty]] as const).map(([id,label,count])=><button key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label} <span>{count}</span></button>)}</div>
 {notice&&<p role="status" className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{notice}</p>}
 <div className="fek-stock-list">
 {visible.map(p=><article key={p.id} className="fek-stock-row"><div className="fek-stock-identity"><span className="fek-stock-icon"><Package size={22}/></span><div className="min-w-0"><h3 className="font-black break-words">{p.name}</h3><span className="text-xs text-steel break-all">SKU: {p.sku}</span>{p.manufacturer&&<p className="text-xs text-steel break-words">{p.manufacturer}</p>}{p.ean&&<p className="text-xs text-steel break-all">EAN: {p.ean}</p>}{p.oeNumber&&<p className="text-xs text-steel break-all">OE: {p.oeNumber}</p>}{p.manufacturerNumber&&<p className="text-xs text-steel break-all">Hersteller-Nr.: {p.manufacturerNumber}</p>}</div></div><div className="fek-stock-quantity"><span className={p.quantity<=0?"fek-stock-status empty":p.quantity<=p.lowStockAt?"fek-stock-status low":"fek-stock-status good"}>{p.quantity<=0?"Leer":p.quantity<=p.lowStockAt?"Niedrig":"Verfügbar"}</span><strong>{fmt(p.quantity)} <small>Stk.</small></strong><span className="text-xs text-steel">Min. {p.lowStockAt}</span><div className="fek-stock-meter"><span style={{width:Math.min(100,p.quantity/Math.max(1,p.lowStockAt*2)*100)+"%",background:p.quantity<=p.lowStockAt?"#d97706":"#159669"}}/></div></div><div className="fek-stock-prices">{p.purchasePrice!==undefined&&<span>EK <strong>{currency.format(p.purchasePrice)}</strong></span>}<span>VK <strong>{currency.format(p.sellingPrice)}</strong></span>{p.purchasePrice!==undefined&&<span>Diff. <strong>{currency.format(p.sellingPrice-p.purchasePrice)}</strong></span>}</div><div className="fek-stock-actions"><button title="Wareneingang" onClick={()=>open(p,"in")} className="fek-action secondary"><ArrowDownToLine size={17}/> Eingang</button><button title="Warenausgang" onClick={()=>open(p,"out")} disabled={p.quantity<=0} className="fek-action secondary"><ArrowUpFromLine size={17}/> Ausgang</button><button title="Artikelakte" aria-label={"Artikelakte "+p.name} onClick={()=>{setSelectedId(p.id);setPlanner(false);window.scrollTo({top:0,behavior:"instant"})}} className="fek-action secondary"><ClipboardList size={17}/> Akte</button>{canDelete&&<button title="Artikel bearbeiten" aria-label="Artikel bearbeiten" onClick={()=>open(p,"edit")} className="fek-action secondary"><Pencil size={17}/></button>}{canDelete&&<button title="Artikel löschen" aria-label="Artikel löschen" onClick={()=>onDelete(p.id)} className="fek-action secondary"><Trash2 size={17}/></button>}</div></article>)}
 {!visible.length&&<div className="fek-stock-empty"><Package size={35}/><h3 className="font-black text-lg">{parts.length?"Keine passenden Artikel":"Ihr Lager ist noch leer"}</h3><p className="text-sm text-steel">{parts.length?"Ändern Sie die Suche oder den Filter.":"Legen Sie den ersten Artikel mit Bestand und Preisen an."}</p>{(parts.length>0||canDelete)&&<button className="fek-action primary" onClick={parts.length?()=>{setFilter("all");setQuery("")}:()=>onCreate()}>{parts.length?"Filter zurücksetzen":"Artikel anlegen"}</button>}</div>}
 </div></section>
 {dialog&&<div className="fek-create-overlay fixed inset-0 z-[80] grid place-items-center bg-black/50 px-4 backdrop-blur-sm"><form onSubmit={submit} role="dialog" aria-modal="true" aria-label="Lagerbuchung" className="fek-create-dialog fek-stock-panel w-full max-w-lg overflow-auto"><div className="flex justify-between gap-3"><div><h2 className="text-xl font-black">{dialog.mode==="edit"?"Artikel bearbeiten":dialog.mode==="in"?"Wareneingang buchen":"Warenausgang buchen"}</h2><p className="text-sm text-steel">{dialog.part.name} · {fmt(dialog.part.quantity)} Stk.</p></div><button type="button" disabled={busy} onClick={()=>setDialog(null)} aria-label="Schließen" className="fek-action secondary"><X size={20}/></button></div><div className="grid gap-3 sm:grid-cols-2 mt-4">{dialog.mode==="edit"?([["name","Artikelname","text",dialog.part.name],["sku","Artikelnummer (SKU)","text",dialog.part.sku],["ean","EAN / GTIN (optional)","text",dialog.part.ean??""],["manufacturer","Hersteller (optional)","text",dialog.part.manufacturer??""],["manufacturerNumber","Hersteller-Artikelnummer (optional)","text",dialog.part.manufacturerNumber??""],["oeNumber","OE-Nummer (optional)","text",dialog.part.oeNumber??""],["purchasePrice","Einkaufspreis (€)","number",dialog.part.purchasePrice],["sellingPrice","Verkaufspreis (€)","number",dialog.part.sellingPrice],["lowStockAt","Mindestbestand","number",dialog.part.lowStockAt]] as const).map(([name,label,type,val])=><label key={name} className="fek-form-label">{label}<input required={!["ean","manufacturer","manufacturerNumber","oeNumber"].includes(name)} name={name} type={type} inputMode={name==="ean"?"numeric":undefined} maxLength={name==="ean"?14:type==="text"?128:undefined} defaultValue={val} min={type==="number"?0:undefined} step={name.endsWith("Price")?"0.01":undefined}/></label>):<label className="fek-form-label sm:col-span-2">Menge (Stück)<input autoFocus required name="amount" type="number" step="1" min="1" max={dialog.mode==="out"?dialog.part.quantity:1000000} defaultValue="1"/></label>}</div>{error&&<p role="alert" className="mt-4 text-sm font-bold text-red-600 dark:text-red-300">{error}</p>}<div className="mt-5 flex gap-2"><button disabled={busy} type="button" onClick={()=>setDialog(null)} className="fek-action secondary flex-1">Abbrechen</button><button disabled={busy} className="fek-action primary flex-1">{busy?"Speichern…":dialog.mode==="edit"?"Speichern":"Buchen"}</button></div></form></div>}
 </div>
}
