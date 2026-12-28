"use client";
import {useRef,useState} from "react";
import {ArrowLeft,ArrowRight,Camera,CheckCircle2,ClipboardList,Package,Plus,Search,Pencil,LayoutGrid,List,Clock3,X,ChevronDown,Trash2,BookOpen} from "lucide-react";
import {OrderDocumentation} from "@/components/order-documentation";
import {displayPlate} from "@/lib/format";
import type {WorkOrder} from "@/lib/workshop-types";
import type {Part} from "@/components/inventory";
import {OrderMaterials} from "@/components/record-editor";
import {closedOrder,nextOrderStatus,orderMatches,workflowLabels,groupWorkshopOrders,orderInFilter,orderStatusOptions,sortWorkshopOrders,type BoardLaneId,type OrderFilter,type OrderSort} from "@/lib/workshop-workflow";

type Props={initialOrderId?:string|null;orders:WorkOrder[];allOrders?:WorkOrder[];parts:Part[];onOpenTechnical?:(id:string)=>void;onEdit:(o:WorkOrder)=>void;onMaterials:(id:string,v:Record<string,string>)=>Promise<void>;onStatusChange:(id:string,status:string)=>Promise<void>;onCreate:()=>void;onDelete:(id:string)=>void;canCloseOrder:boolean};
const filters: {id:OrderFilter;label:string}[]=[
 {id:"all",label:"Alle"},{id:"active",label:"Offen"},{id:"waiting",label:"Wartet auf Teile"},{id:"ready",label:"Abholbereit"},{id:"collected",label:"Abgeholt"}
];
const statusTone:Record<string,string>={GEPLANT:"planned",ANGENOMMEN:"accepted",DIAGNOSE_LAEUFT:"accepted",WARTET_AUF_TEILE:"waiting",IN_ARBEIT:"working",FERTIG:"ready",BEZAHLT:"ready",ABGEHOLT:"collected"};
function OrderStatus({status}:{status:string}) {
 return <span className="fek-order-status" data-tone={statusTone[status]||"planned"}>{workflowLabels[status]||status}</span>;
}
const moveTo=(id:string)=>document.getElementById(id)?.scrollIntoView({block:"start",behavior:"instant"});
const formatHours=(hours:number)=>new Intl.NumberFormat("de-DE",{maximumFractionDigits:2}).format(hours)+" h";

export function WorkshopOrders({initialOrderId,orders,allOrders=orders,parts,onOpenTechnical,onEdit,onMaterials,onStatusChange,onCreate,onDelete,canCloseOrder}:Props){
 const [query,setQuery]=useState(""),[filter,setFilter]=useState<OrderFilter>("all"),[id,setId]=useState<string|null>(initialOrderId??null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[view,setView]=useState<"board"|"list">("board");
 const [sort,setSort]=useState<OrderSort>("newest"),[draft,setDraft]=useState<{id:string;base:string;target:string}|null>(null);
 const inFlight=useRef(false),returnScroll=useRef<number|null>(null);
 const selected=orders.find(o=>o.id===id);
 const matches=orders.filter(o=>orderMatches(o,query));
 const visible=sortWorkshopOrders(matches.filter(o=>orderInFilter(o.status,filter)),sort);
 const openOrder=(o:WorkOrder)=>{returnScroll.current=window.scrollY;setId(o.id);setDraft(null);setError("");setNotice("");window.scrollTo({top:0,behavior:"instant"});};
 const closeOrder=()=>{setId(null);setDraft(null);setError("");setNotice("");const previous=returnScroll.current;returnScroll.current=null;requestAnimationFrame(()=>window.scrollTo({top:previous??0,behavior:"instant"}));};
 const change=async(o:WorkOrder,status:string)=>{
  if(inFlight.current||status===o.status||!orderStatusOptions(o.status,canCloseOrder).includes(status))return;
  inFlight.current=true;setBusy(true);setError("");setNotice("");
  try{await onStatusChange(o.id,status);setDraft(null);setNotice("Status gespeichert: "+(workflowLabels[status]||status));}
  catch(e){setError(e instanceof Error?e.message:"Speichern fehlgeschlagen.");}
  finally{inFlight.current=false;setBusy(false);}
 };
 if(selected){
  const o=selected,next=nextOrderStatus(o.status),options=orderStatusOptions(o.status,canCloseOrder);
  const target=draft?.id===o.id&&draft.base===o.status?draft.target:o.status;
  const quickNext=next&&next!=="BEZAHLT"&&options.includes(next)?next:undefined;
  const protectedOrder=!canCloseOrder&&["BEZAHLT","ABGEHOLT"].includes(o.status);
  const knownDeleteBlock=!!o.invoice||o.parts.length>0;
  return <div className="space-y-4 min-w-0">
   <button type="button" className="fek-action secondary" disabled={busy} onClick={closeOrder}><ArrowLeft size={17}/>{view==="board"?"Werkstatt-Board":"Auftragsliste"}</button>
   <section className="fek-stock-panel fek-order-detail">
    <div className="flex flex-wrap items-start justify-between gap-3">
     <div className="min-w-0 flex-1"><p className="text-sm font-bold text-signal break-words">{o.number}</p><h2 className="mt-1 text-2xl font-black [overflow-wrap:anywhere]">{displayPlate(o.vehicle.licensePlate)}</h2><p className="mt-1 text-sm text-steel">{o.vehicle.brand} {o.vehicle.model} · {o.customer.name}</p></div>
     <OrderStatus status={o.status}/>
    </div>
    <div className="fek-order-summary mt-4">
     <div><Clock3 size={17}/><span>Arbeitszeit</span><strong>{formatHours(o.laborHours)}</strong></div>
     <div><Package size={17}/><span>Material</span><strong>{o.parts.length} Pos.</strong></div>
    </div>
    <div className="mt-4 grid gap-2 sm:grid-cols-2">
     <button type="button" className="fek-action secondary" onClick={()=>onEdit(o)} disabled={busy}><Pencil size={17}/> Arbeitsdaten bearbeiten</button>
     {quickNext&&<button type="button" disabled={busy||target!==o.status} className="fek-action primary" onClick={()=>void change(o,quickNext)}>{busy?"Speichern…":workflowLabels[quickNext]} <ArrowRight size={17}/></button>}
    </div>
    {protectedOrder?<p className="mt-3 text-sm text-steel">Zahlung und Abholung verwaltet der Admin.</p>:<div className="fek-order-status-form mt-4">
     <label className="fek-form-label min-w-0">Status ändern<select className="fek-edit-input w-full" disabled={busy} value={target} onChange={e=>{setDraft({id:o.id,base:o.status,target:e.target.value});setNotice("");setError("");}}>
      {(!options.includes(o.status)&&<option value={o.status}>{workflowLabels[o.status]||o.status}</option>)}
      {options.map(s=><option key={s} value={s}>{workflowLabels[s]||s}</option>)}
     </select></label>
     <button type="button" className="fek-action primary" disabled={busy||target===o.status} onClick={()=>void change(o,target)}>{busy?"Speichern…":"Status speichern"}</button>
    </div>}
    {error&&<p role="alert" className="fek-order-feedback error">{error}</p>}
    {notice&&<p role="status" className="fek-order-feedback success"><CheckCircle2 size={16}/>{notice}</p>}
   </section>
   <nav className="fek-order-jumps" aria-label="Auftragsbereiche">
    <button className="fek-action secondary" type="button" onClick={()=>moveTo("order-work")}><ClipboardList size={17}/> Arbeiten</button>
    {onOpenTechnical&&<button type="button" className="fek-action secondary" onClick={()=>onOpenTechnical(o.vehicle.id)}><BookOpen size={17}/> Technische Daten</button>}
    <button className="fek-action secondary" type="button" onClick={()=>moveTo("order-material")}><Package size={17}/> Material</button>
    <button className="fek-action secondary" type="button" onClick={()=>moveTo("order-doc")}><Camera size={17}/> Doku</button>
   </nav>
   <section id="order-work" className="fek-stock-panel fek-order-section">
    <div className="flex items-center justify-between gap-2 mb-3"><h3 className="text-lg font-black">Arbeitsdaten</h3></div>
    <div className="grid gap-3 sm:grid-cols-2">{[["Kundenwunsch",o.customerComplaint],["Diagnose",o.diagnosis],["Durchgeführte Arbeiten",o.workPerformed],["Interne Notizen",o.mechanicNotes]].map(([label,value])=><div key={label} className="fek-due-card"><span className="text-sm text-steel">{label}</span><p className="whitespace-pre-wrap break-words font-bold">{value||"Noch nicht erfasst"}</p></div>)}</div>
   </section>
   <section id="order-material" className="fek-stock-panel fek-order-section"><OrderMaterials items={o.parts} parts={parts} vehicle={o.vehicle} orders={allOrders} editable={!closedOrder(o.status)&&!o.invoice} onSave={v=>onMaterials(o.id,v)}/></section>
   <div id="order-doc" className="fek-order-section"><OrderDocumentation key={o.id} orderId={o.id} orderStatus={o.status}/></div>
   {canCloseOrder&&(knownDeleteBlock?<p className="text-sm text-steel">Auftrag enthält Material oder einen Beleg und kann nicht gelöscht werden.</p>:<button type="button" className="fek-action secondary fek-order-delete" disabled={busy} onClick={()=>onDelete(o.id)}><Trash2 size={16}/> Auftrag löschen</button>)}
  </div>;
 }
 return <div className="space-y-4 min-w-0">
  <section className="fek-stock-panel">
   <div className="fek-stock-toolbar"><h2 className="text-xl font-black">Arbeitsaufträge</h2><button className="fek-action primary" onClick={onCreate}><Plus size={18}/> Auftrag erstellen</button></div>
   <div className="mb-3 grid grid-cols-2 gap-2" role="group" aria-label="Auftragsansicht"><button type="button" aria-pressed={view==="board"} onClick={()=>setView("board")} className={"fek-action "+(view==="board"?"primary":"secondary")}><LayoutGrid size={17}/> Board</button><button type="button" aria-pressed={view==="list"} onClick={()=>setView("list")} className={"fek-action "+(view==="list"?"primary":"secondary")}><List size={17}/> Liste</button></div>
   <div className="fek-stock-search"><Search size={18}/><input aria-label="Auftrag suchen" placeholder="Auftrag, Kunde oder Kennzeichen" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button className="fek-order-search-clear" type="button" aria-label="Suche löschen" onClick={()=>setQuery("")}><X size={17}/></button>}</div>
   <div className="fek-stock-tabs fek-order-filters mt-4" role="group" aria-label="Aufträge filtern">{filters.map(f=><button type="button" key={f.id} aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}>{f.label} <span>{matches.filter(o=>orderInFilter(o.status,f.id)).length}</span></button>)}</div>
   <div className="fek-order-results mt-3"><p role="status" className="text-sm font-semibold text-steel">{visible.length} von {orders.length} Aufträgen</p><label className="fek-order-sort"><span className="sr-only">Aufträge sortieren</span><select value={sort} onChange={e=>setSort(e.target.value as OrderSort)}><option value="newest">Neueste zuerst</option><option value="oldest">Älteste zuerst</option><option value="status">Nach Status</option></select><ChevronDown size={16} aria-hidden="true"/></label></div>
  </section>
  {!visible.length?<section className="fek-stock-panel"><div className="fek-stock-empty"><ClipboardList size={32}/><strong>{orders.length?"Keine passenden Aufträge":"Noch keine Aufträge"}</strong>{orders.length>0&&<button type="button" className="fek-action secondary" onClick={()=>{setQuery("");setFilter("all");}}>Filter zurücksetzen</button>}</div></section>:view==="board"?<WorkshopBoard orders={visible} onOpen={openOrder}/>:<section className="fek-stock-panel grid gap-2">{visible.map(o=><OrderCard key={o.id} order={o} onOpen={openOrder}/>)}</section>}
 </div>;
}
const laneTone:Record<BoardLaneId,string>={planned:"!border-l-slate-400",accepted:"!border-l-blue-500",waiting:"!border-l-amber-500",working:"!border-l-signal",ready:"!border-l-emerald-500",collected:"!border-l-slate-500",other:"!border-l-slate-400"};
function OrderCard({order:o,onOpen}:{order:WorkOrder;onOpen:(o:WorkOrder)=>void}){
 return <button type="button" onClick={()=>onOpen(o)} aria-label={"Auftrag "+o.number+" öffnen"} className="fek-board-card fek-order-card block w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-signal focus-visible:ring-2 focus-visible:ring-signal dark:border-white/10 dark:bg-white/5">
  <span className="flex flex-wrap items-center justify-between gap-2"><span className="break-all text-xs font-bold text-steel">{o.number}</span><OrderStatus status={o.status}/></span>
  <strong className="mt-2 block break-words text-base">{displayPlate(o.vehicle.licensePlate)}</strong>
  <span className="block break-words text-sm font-semibold">{o.vehicle.brand} {o.vehicle.model}</span>
  <span className="block break-words text-xs text-steel">{o.customer.name}</span>
  <span className="mt-2 block line-clamp-2 break-words text-sm text-steel">{o.customerComplaint}</span>
  <span className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold"><span className="inline-flex items-center gap-1"><Clock3 size={14}/>{formatHours(o.laborHours)}</span><span className="inline-flex items-center gap-1 text-signal">Öffnen <ArrowRight size={14}/></span></span>
 </button>;
}
function WorkshopBoard({orders,onOpen}:{orders:WorkOrder[];onOpen:(o:WorkOrder)=>void}){
 const lanes=groupWorkshopOrders(orders);
 const [showEmpty,setShowEmpty]=useState(false);
 const shown=showEmpty?lanes:lanes.filter(lane=>lane.orders.length>0);
 return <section aria-label="Werkstatt-Board" className="min-w-0 space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-black">Werkstatt-Board</h2><button type="button" aria-pressed={showEmpty} className="fek-action secondary" onClick={()=>setShowEmpty(v=>!v)}>{showEmpty?"Leere Spalten ausblenden":"Alle Spalten anzeigen"}</button></div>
  <div className="grid min-w-0 grid-cols-1 items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">
   {shown.map(lane=><section key={lane.id} className={"fek-stock-panel fek-board-lane min-w-0 !border-l-4 "+laneTone[lane.id]}>
    <div className="flex items-center justify-between gap-2 pb-3"><h3 className="min-w-0 break-words font-black">{lane.label}</h3><span className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-sm font-black tabular-nums dark:bg-white/10">{lane.orders.length}</span></div>
    <div className="space-y-2">{lane.orders.map(o=><OrderCard key={o.id} order={o} onOpen={onOpen}/>)}</div>
    {!lane.orders.length&&<p className="rounded-md border border-dashed border-slate-200 px-3 py-2 text-xs text-steel dark:border-white/10">Keine Aufträge</p>}
   </section>)}
  </div>
 </section>;
}
