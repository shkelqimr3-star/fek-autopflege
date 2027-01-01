"use client";
import { germanCount } from "@/lib/german-count";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Car, CalendarDays, ClipboardCheck, ClipboardList, FileText, Gauge, Wrench, Bell, Pencil, Plus, Search, Download, Package, History, Box } from "lucide-react";
import type { AppData, UserRole, Vehicle } from "@/lib/workshop-types";
import { formatDate, number, displayPlate } from "@/lib/format";
import { daysUntil, vehicleActivity, filterVehicleActivity, type Activity } from "@/lib/workshop-insights";

import { PartFitmentLookup } from "./part-fitment-lookup";
import { MaintenanceWorkspace } from "./maintenance-workspace";
import { VehicleServiceEditor } from "./vehicle-service-editor";
import type { ServiceEntry } from "@/lib/vehicle-service-history";

const eventTypes = {
  service: { label: "Service (manuell)", icon: History },
  order: { label: "Auftrag", icon: Wrench },
  appointment: { label: "Termin", icon: CalendarDays },
  inspection: { label: "Prüfbericht", icon: ClipboardCheck },
  invoice: { label: "Beleg", icon: FileText }
} as const;
type Filter = "all" | Activity["type"];
const fmtDate = (date?: string | null) => date && Number.isFinite(Date.parse(date)) ? formatDate(date) : "Nicht erfasst";
const status = (value: string) => ({
  ANGEFRAGT:"Angefragt", BESTAETIGT:"Bestätigt", STORNIERT:"Storniert", ABGESCHLOSSEN:"Abgeschlossen", GEPLANT:"Geplant", ANGENOMMEN:"Angenommen", DIAGNOSE_LAEUFT:"Diagnose läuft", WARTET_AUF_TEILE:"Wartet auf Teile", IN_ARBEIT:"In Arbeit", FERTIG:"Fertig", BEZAHLT:"Bezahlt", ABGEHOLT:"Abgeholt", OFFEN:"Offen", UNBEZAHLT:"Unbezahlt", TEILZAHLUNG:"Teilzahlung", TEILWEISE_BEZAHLT:"Teilzahlung"
} as Record<string,string>)[value] || value.replaceAll("_"," ");

function Due({label,date}:{label:string;date?:string|null}) {
  const days = daysUntil(date);
  return <div className="fek-due-card">
    <span className="text-sm font-bold text-steel">{label}</span>
    <strong className="text-lg">{fmtDate(date)}</strong>
    <span className={days===null?"text-steel":days<0?"text-red-600 dark:text-red-300":days<=30?"text-amber-700 dark:text-amber-300":"text-emerald-700 dark:text-emerald-300"}>
      {days===null?"Kein Datum":days<0?`${germanCount(-days, "Tag", "Tage")} überfällig`:days===0?"Heute fällig":days===1?"Morgen fällig":`In ${days} Tagen`}
    </span>
  </div>;
}
function Fact({label,value}:{label:string;value:string}) {return <div className="min-w-0"><dt className="text-xs font-semibold text-steel">{label}</dt><dd className="mt-1 break-words font-bold">{value||"–"}</dd></div>;}

export function VehicleFiles({initialVehicleId,vehicles,data,role,onEdit,onCreate,onDelete,onOpenOrder,onOpenPart,onOpenTechnical,onRefresh}:{
  initialVehicleId?:string|null;vehicles:Vehicle[];data:AppData;role:UserRole;onEdit:(v:Vehicle)=>void;onCreate:()=>void;onDelete:(id:string)=>void;onOpenOrder?:(id:string)=>void;onOpenPart?:(id:string)=>void;onOpenTechnical?:(id:string)=>void;onRefresh:()=>Promise<void>
}) {
  const [selectedId,setSelectedId]=useState<string|null>(initialVehicleId??null);
  const [filter,setFilter]=useState<Filter>("all");
  const [search,setSearch]=useState("");
  const [historyQuery,setHistoryQuery]=useState("");
  const [history,setHistory]=useState<{vehicleId:string;entries:ServiceEntry[];error:string;loading:boolean}|null>(null);
  const [reload,setReload]=useState(0);
  const selected=data.vehicles.find(v=>v.id===selectedId);
  const historyVehicleId=selected?.id;
  useEffect(()=>{
    if(!historyVehicleId||role==="Reception"){setHistory(null);return;}
    const controller=new AbortController();
    setHistory({vehicleId:historyVehicleId,entries:[],error:"",loading:true});
    void fetch("/api/vehicle-history?vehicleId="+encodeURIComponent(historyVehicleId),{cache:"no-store",signal:controller.signal})
      .then(async response=>{if(!response.ok)throw Error("Manuelle Servicehistorie konnte nicht geladen werden.");return response.json();})
      .then(result=>{if(!controller.signal.aborted)setHistory(h=>h?.vehicleId===historyVehicleId?{...h,entries:result.entries,loading:false}:h);})
      .catch(()=>{if(!controller.signal.aborted)setHistory(h=>h?.vehicleId===historyVehicleId?{...h,error:"Manuelle Servicehistorie konnte nicht geladen werden.",loading:false}:h);});
    return ()=>controller.abort();
  },[historyVehicleId,role,reload]);
  const entries=history?.vehicleId===historyVehicleId?history?.entries??[]:[];
  const activity=useMemo(()=>selected?vehicleActivity(data,selected,role,entries):[],[data,selected,role,entries]);
  const visibleActivities=filterVehicleActivity(activity,filter,historyQuery);
  const reminders=selected?data.reminders.filter(r=>r.vehicle?.id===selected.id&&!r.done):[];
  const filters:Filter[]=role==="Mechanic"?["all","service","order","appointment","inspection"]:role==="Reception"?["all","appointment","invoice"]:["all","service","order","appointment","inspection","invoice"];
  const choose=(v:Vehicle)=>{setSelectedId(v.id);setFilter("all");setHistoryQuery("");window.scrollTo({top:0,behavior:"instant"});};
  if(selected) return <div className="space-y-4">
    <button className="fek-action secondary" onClick={()=>setSelectedId(null)}><ArrowLeft size={17}/> Fahrzeugliste</button>
    <section className="fek-stock-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3"><span className="fek-stock-icon"><Car size={24}/></span><div className="min-w-0"><p className="text-sm text-steel font-bold">{selected.customer?.name || "Kunde nicht erfasst"}</p><h2 className="text-2xl font-black break-words">{selected.brand} {selected.model}</h2><p className="mt-1 font-bold text-signal break-words">{displayPlate(selected.licensePlate)}</p></div></div>
        <button className="fek-action primary" onClick={()=>onEdit(selected)}><Pencil size={16}/> Bearbeiten</button>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        <Fact label="Kilometerstand" value={selected.mileage==null?"–":number.format(selected.mileage)+" km"}/><Fact label="FIN / VIN" value={selected.vin||"–"}/>
        <Fact label="HSN / TSN" value={[selected.hsn,selected.tsn].filter(Boolean).join(" / ")}/><Fact label="Erstzulassung" value={fmtDate(selected.firstRegistration)}/><Fact label="Typ / Variante" value={selected.typeVariant||"–"}/><Fact label="Leistung" value={selected.powerKw?number.format(selected.powerKw)+" kW":"–"}/><Fact label="Hubraum" value={selected.displacementCc?number.format(selected.displacementCc)+" cm³":"–"}/><Fact label="Baujahr" value={selected.year==null?"–":String(selected.year)}/><Fact label="Kraftstoff" value={selected.fuelType}/>
        <Fact label="Motor" value={selected.engine||"–"}/><Fact label="Letzter Ölservice" value={fmtDate(selected.lastOilService)}/>
      </dl>
      {selected.notes&&<div className="mt-4 rounded-lg bg-slate-100 p-3 text-sm dark:bg-white/5"><strong>Fahrzeugnotizen</strong><p className="mt-1 whitespace-pre-wrap break-words">{selected.notes}</p></div>}
    </section>
    <div className="grid gap-3 sm:grid-cols-2"><Due label="TÜV / HU" date={selected.tuvDate}/><Due label="Nächster Ölservice" date={selected.nextOilService}/></div>
    {role!=="Reception"&&onOpenTechnical&&<button type="button" className="fek-action secondary w-full" onClick={()=>onOpenTechnical(selected.id)}><Box size={18}/> 3D-Explorer öffnen</button>}
    {role!=="Reception"&&<PartFitmentLookup key={selected.id} vehicle={selected} parts={data.parts} orders={data.workOrders} onSelectPart={onOpenPart} selectLabel="Artikelakte öffnen" onOpenOrder={onOpenOrder}/>}
    <MaintenanceWorkspace key={selected.id} vehicle={selected} plans={(data.maintenancePlans??[]).filter(p=>p.vehicleId===selected.id)} canEdit={role!=="Reception"} onChanged={async()=>{await onRefresh();setReload(r=>r+1);}}/>
    <section className="fek-stock-panel">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-black"><Bell size={20}/> Offene Erinnerungen</h2>
      {reminders.length?<ul className="space-y-2">{reminders.map(r=><li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 text-sm dark:border-white/10"><span className="break-words font-semibold">{r.message||r.type}</span><span className="text-steel">{fmtDate(r.dueAt)}</span></li>)}</ul>:<p className="text-sm text-steel">Keine offenen Erinnerungen.</p>}
    </section>
    <section className="fek-stock-panel">
      <h2 className="text-xl font-black">Fahrzeugakte</h2>
      <p className="mt-1 text-sm text-steel">Aufträge, Teile und dokumentierte Services dieses Fahrzeugs.</p>
      {role!=="Reception"&&<>
        {history?.vehicleId===selected.id&&history.loading&&<p role="status" className="mt-2 text-sm text-steel">Servicehistorie wird geladen …</p>}
        {history?.vehicleId===selected.id&&history.error&&<div role="alert" className="mt-3 text-sm text-red-600"><p>{history.error}</p><button className="fek-action secondary mt-2" onClick={()=>setReload(r=>r+1)}>Erneut laden</button></div>}
        {history?.vehicleId===selected.id&&!history.loading&&!history.error&&<VehicleServiceEditor key={selected.id} vehicleId={selected.id} onAdded={entry=>{setHistory(h=>h?.vehicleId===entry.vehicleId?{...h,entries:[entry,...h.entries.filter(e=>e.id!==entry.id)]}:h);setFilter("service");setHistoryQuery("");}}/>}
      </>}
      <label className="fek-stock-search mt-4"><Search size={18}/><input aria-label="Fahrzeughistorie durchsuchen" value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)} placeholder="Arbeit, Ersatzteil, Werkstatt, Datum suchen"/></label>
      <div className="fek-stock-tabs mt-4" role="group" aria-label="Fahrzeugakte filtern">
        {filters.map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f==="all"?"Alle":eventTypes[f].label} <span>{activity.filter(a=>f==="all"||a.type===f).length}</span></button>)}
      </div>
      {visibleActivities.map(a=>{const Icon=eventTypes[a.type].icon;return <article key={a.type+":"+a.id} className="fek-vehicle-event">
        <span className="fek-stock-icon"><Icon size={19}/></span><div className="min-w-0"><span className="text-xs text-steel">{eventTypes[a.type].label} · {fmtDate(a.date)}</span><h3 className="font-black break-words">{a.title}</h3>{a.status&&<span className="text-sm font-semibold text-signal">{status(a.status)}</span>}{a.description&&<p className="mt-2 text-sm break-words whitespace-pre-wrap">{a.description}</p>}{a.extra&&<p className="mt-1 text-sm text-steel whitespace-pre-wrap break-words">{a.extra}</p>}{a.mileage!=null&&<p className="mt-2 text-sm font-bold">{number.format(a.mileage)} km</p>}{a.workshop&&<p className="text-sm text-steel break-words">Werkstatt: {a.workshop}</p>}{a.materials&&a.materials.length>0&&<div className="mt-3 rounded-lg bg-slate-400/10 p-2"><strong className="flex items-center gap-1 text-sm"><Package size={16}/> Gebuchte Ersatzteile</strong><ul className="mt-1 space-y-1 text-sm">{a.materials.map((p,i)=><li className="break-words" key={i}>{p.quantity} × {p.name}{p.sku&&<span className="text-steel break-all"> · {p.sku}</span>}</li>)}</ul></div>}{a.type==="order"&&onOpenOrder&&<button className="fek-action secondary mt-3" onClick={()=>onOpenOrder(a.id)}>Auftrag öffnen <ArrowRight size={16}/></button>}</div>
        {a.pdf&&<a href={a.pdf} target="_blank" rel="noopener noreferrer" className="fek-action secondary"><Download size={16}/> PDF</a>}
      </article>})}
      {!visibleActivities.length&&<div className="fek-stock-empty"><ClipboardList size={28}/><strong>{historyQuery?"Keine passenden Vorgänge":"Keine Vorgänge vorhanden"}</strong><p className="text-sm text-steel">{historyQuery?"Suchbegriff ändern oder Filter zurücksetzen.":"Hier erscheinen die dokumentierten Vorgänge, sobald sie erfasst und diesem Fahrzeug zugeordnet sind."}</p></div>}
      {role!=="Mechanic"&&<p className="mt-3 text-xs text-steel">Belege ohne eindeutige Fahrzeugzuordnung erscheinen nicht in dieser Akte.</p>}
    </section>
  </div>;
  const list=vehicles.filter(v=>[v.brand,v.model,v.licensePlate,v.vin,v.hsn,v.tsn,v.customer?.name].filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return <div className="space-y-4">
    <section className="fek-stock-panel">
      <div className="fek-stock-toolbar"><div><h2 className="text-xl font-black">Fahrzeugübersicht</h2><p className="text-sm text-steel">{germanCount(data.vehicles.length, "Fahrzeug", "Fahrzeuge")} erfasst</p></div><button onClick={onCreate} className="fek-action primary"><Plus size={18}/> Fahrzeug anlegen</button></div>
      <label className="fek-stock-search"><Search size={18}/><input aria-label="Fahrzeug suchen" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Kennzeichen, FIN, HSN/TSN, Modell oder Kunde"/></label>
    </section>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {list.map(v=>{const days=daysUntil(v.tuvDate);return <article key={v.id} className="fek-stock-panel flex flex-col gap-3"><div className="flex justify-between gap-2"><div className="min-w-0"><p className="text-sm font-bold text-signal break-words">{displayPlate(v.licensePlate)}</p><h3 className="text-lg font-black break-words">{v.brand} {v.model}</h3><p className="mt-1 text-sm text-steel break-words">{v.customer?.name||"–"}</p></div><Car size={23} className="shrink-0 text-steel"/></div>
        <div className="flex flex-wrap gap-2 text-sm"><span className="flex items-center gap-1"><Gauge size={17}/> {v.mileage==null?"Kilometerstand offen":number.format(v.mileage)+" km"}</span><span className={days!==null&&days<0?"font-bold text-red-600 dark:text-red-300":"text-steel"}>HU: {fmtDate(v.tuvDate)}</span></div>
        <button className="fek-action primary w-full mt-auto" onClick={()=>choose(v)}>Fahrzeugakte öffnen <ArrowRight size={17}/></button><div className="flex gap-2"><button onClick={()=>onEdit(v)} className="fek-action secondary flex-1"><Pencil size={15}/> Bearbeiten</button>{role==="Admin"&&<button onClick={()=>onDelete(v.id)} className="fek-action secondary">Löschen</button>}</div>
      </article>})}
    </div>
    {!list.length&&<div className="fek-stock-panel fek-stock-empty"><Car size={36}/><strong>{data.vehicles.length?"Keine passenden Fahrzeuge":"Noch keine Fahrzeuge"}</strong>{data.vehicles.length?<button className="fek-action secondary" onClick={()=>setSearch("")}>Lokale Suche zurücksetzen</button>:<button className="fek-action primary" onClick={onCreate}>Erstes Fahrzeug anlegen</button>}</div>}
  </div>;
}
