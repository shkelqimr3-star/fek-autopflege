"use client";
import {useState} from "react";
import {ArrowLeft,ArrowRight,ClipboardList,Plus,Search,Pencil,LayoutGrid,List} from "lucide-react";
import {OrderDocumentation} from "@/components/order-documentation";
import {displayPlate} from "@/lib/format";
import type {WorkOrder} from "@/lib/workshop-types";
import type {Part} from "@/components/inventory";
import {OrderMaterials} from "@/components/record-editor";
import {closedOrder,nextOrderStatus,orderMatches,orderStatuses,workflowLabels,groupWorkshopOrders,type BoardLaneId} from "@/lib/workshop-workflow";
export function WorkshopOrders({initialOrderId,orders,parts,onEdit,onMaterials,onStatusChange,onCreate,onDelete,canCloseOrder}:{initialOrderId?:string|null;orders:WorkOrder[];parts:Part[];onEdit:(o:WorkOrder)=>void;onMaterials:(id:string,v:Record<string,string>)=>Promise<void>;onStatusChange:(id:string,status:string)=>Promise<void>;onCreate:()=>void;onDelete:(id:string)=>void;canCloseOrder:boolean}){
 const [query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[id,setId]=useState<string|null>(initialOrderId??null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[view,setView]=useState<"board"|"list">("board");
 const selected=orders.find(o=>o.id===id);
 const filters=[{id:"all",label:"Alle",count:orders.length},{id:"active",label:"Offen",count:orders.filter(o=>!closedOrder(o.status)).length},{id:"waiting",label:"Wartet auf Teile",count:orders.filter(o=>o.status==="WARTET_AUF_TEILE").length},{id:"done",label:"Fertig / abgeholt",count:orders.filter(o=>closedOrder(o.status)).length}];
 const visible=orders.filter(o=>orderMatches(o,query)&&(filter==="all"||filter==="active"&&!closedOrder(o.status)||filter==="waiting"&&o.status==="WARTET_AUF_TEILE"||filter==="done"&&closedOrder(o.status)));
 const openOrder=(o:WorkOrder)=>{setId(o.id);setError("");window.scrollTo({top:0,behavior:"instant"});};
 const change=async(o:WorkOrder,status:string)=>{if(busy)return;setBusy(true);setError("");try{await onStatusChange(o.id,status);}catch(e){setError(e instanceof Error?e.message:"Speichern fehlgeschlagen.");}finally{setBusy(false);}};
 if(selected){const o=selected,next=nextOrderStatus(o.status);return <div className="space-y-4"><button className="fek-action secondary" onClick={()=>{setId(null);setError("");}}><ArrowLeft size={17}/>{view==="board"?"Werkstatt-Board":"Auftragsliste"}</button><section className="fek-stock-panel"><div className="fek-stock-toolbar"><div className="min-w-0 max-w-full"><p className="text-sm font-bold text-signal">{o.number}</p><h2 className="text-2xl font-black [overflow-wrap:anywhere]">{displayPlate(o.vehicle.licensePlate)}</h2><p className="text-sm text-steel">{o.customer.name} · {o.vehicle.brand} {o.vehicle.model}</p></div><button className="fek-action secondary" onClick={()=>onEdit(o)}><Pencil size={16}/> Bearbeiten</button></div><div className="mt-4 flex flex-wrap gap-2 items-end"><label className="text-sm font-bold">Status<select className="fek-action secondary block mt-1" disabled={busy} value={o.status} onChange={e=>change(o,e.target.value)}>{orderStatuses.filter(s=>canCloseOrder||s===o.status||!["BEZAHLT","ABGEHOLT"].includes(s)).map(s=><option key={s} value={s} disabled={!canCloseOrder&&["BEZAHLT","ABGEHOLT"].includes(s)}>{workflowLabels[s]}</option>)}</select></label>{next&&next!=="BEZAHLT"&&(canCloseOrder||next!=="ABGEHOLT")&&<button disabled={busy} className="fek-action primary" onClick={()=>change(o,next)}>{workflowLabels[next]} <ArrowRight size={16}/></button>}</div>{error&&<p role="alert" className="text-red-600 text-sm mt-3">{error}</p>}</section>
 <section className="fek-stock-panel"><div className="grid gap-3 sm:grid-cols-2">{[["Kundenwunsch",o.customerComplaint],["Diagnose",o.diagnosis],["Durchgeführte Arbeiten",o.workPerformed],["Interne Notizen",o.mechanicNotes]].map(([label,value])=><div key={label} className="fek-due-card"><span className="text-sm text-steel">{label}</span><p className="whitespace-pre-wrap break-words font-bold">{value||"Noch nicht erfasst"}</p></div>)}</div><div className="grid grid-cols-2 gap-3 mt-4"><div className="fek-due-card"><span className="text-sm text-steel">Arbeitszeit</span><strong className="text-xl">{o.laborHours} h</strong></div><div className="fek-due-card"><span className="text-sm text-steel">Materialpositionen</span><strong className="text-xl">{o.parts.length}</strong></div></div><OrderMaterials items={o.parts} parts={parts} editable={!closedOrder(o.status)&&!o.invoice} onSave={v=>onMaterials(o.id,v)}/></section><OrderDocumentation key={o.id} orderId={o.id} orderStatus={o.status}/><button className="fek-action secondary" onClick={()=>onDelete(o.id)}>Auftrag löschen</button></div>;}
 return <div className="space-y-4"><section className="fek-stock-panel"><div className="fek-stock-toolbar"><h2 className="text-xl font-black">Arbeitsaufträge</h2><button className="fek-action primary" onClick={onCreate}><Plus size={18}/> Auftrag erstellen</button></div><div className="mb-3 grid grid-cols-2 gap-2" role="group" aria-label="Auftragsansicht"><button type="button" aria-pressed={view==="board"} onClick={()=>setView("board")} className={"fek-action "+(view==="board"?"primary":"secondary")}><LayoutGrid size={17}/> Board</button><button type="button" aria-pressed={view==="list"} onClick={()=>setView("list")} className={"fek-action "+(view==="list"?"primary":"secondary")}><List size={17}/> Liste</button></div><label className="fek-stock-search"><Search size={18}/><input aria-label="Auftrag suchen" placeholder="Auftrag, Kunde oder Kennzeichen" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="fek-stock-tabs mt-4" role="group" aria-label="Aufträge filtern">{filters.map(f=><button key={f.id} aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}>{f.label} <span>{f.count}</span></button>)}</div></section>{view==="board"?<WorkshopBoard orders={visible} onOpen={openOrder}/>:<section className="fek-stock-panel">{visible.map(o=><div key={o.id} className="fek-workflow-row"><div className="min-w-0 flex-1"><p className="text-xs font-bold text-steel">{o.number}</p><h3 className="font-black break-words">{displayPlate(o.vehicle.licensePlate)} · {o.customer.name}</h3><p className="text-sm text-steel break-words line-clamp-2">{o.customerComplaint}</p><p className="text-sm font-bold mt-1">{workflowLabels[o.status]||o.status} · {o.laborHours} h</p></div><button className="fek-action primary" onClick={()=>openOrder(o)}>Auftrag öffnen <ArrowRight size={16}/></button></div>)}{!visible.length&&<div className="fek-stock-empty"><ClipboardList size={32}/><strong>Keine passenden Aufträge</strong></div>}</section>}</div>;
}

const laneTone:Record<BoardLaneId,string>={
 planned:"!border-l-slate-400",
 accepted:"!border-l-blue-500",
 waiting:"!border-l-amber-500",
 working:"!border-l-signal",
 ready:"!border-l-emerald-500",
 collected:"!border-l-slate-500",
 other:"!border-l-slate-400"
};
function WorkshopBoard({orders,onOpen}:{orders:WorkOrder[];onOpen:(o:WorkOrder)=>void}){
 const lanes=groupWorkshopOrders(orders);
 return <section aria-label="Werkstatt-Board" className="min-w-0 space-y-3">
  <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-xl font-black">Werkstatt-Board</h2><p className="text-sm font-bold text-steel">{orders.length} Aufträge</p></div>
  {!orders.length&&<p role="status" className="fek-stock-panel text-sm font-bold text-steel">Keine passenden Aufträge</p>}
  <div className="grid min-w-0 grid-cols-1 items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">
   {lanes.map(lane=><section key={lane.id} className={"fek-stock-panel fek-board-lane min-w-0 !border-l-4 "+laneTone[lane.id]}>
    <div className="flex items-center justify-between gap-2 pb-3"><h3 className="min-w-0 break-words font-black">{lane.label}</h3><span className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-sm font-black tabular-nums dark:bg-white/10">{lane.orders.length}</span></div>
    <div className="space-y-2">{lane.orders.map(o=><button type="button" key={o.id} onClick={()=>onOpen(o)} aria-label={"Auftrag "+o.number+" öffnen"} className="fek-board-card block w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-signal focus-visible:ring-2 focus-visible:ring-signal dark:border-white/10 dark:bg-white/5">
     <span className="flex flex-wrap items-center justify-between gap-1"><span className="break-all text-xs font-bold text-steel">{o.number}</span><span className="rounded border border-slate-200 px-2 py-1 text-xs font-bold dark:border-white/10">{workflowLabels[o.status]||o.status}</span></span>
     <strong className="mt-2 block break-words text-base">{displayPlate(o.vehicle.licensePlate)}</strong>
     <span className="block break-words text-sm font-semibold">{o.vehicle.brand} {o.vehicle.model}</span>
     <span className="block break-words text-xs text-steel">{o.customer.name}</span>
     <span className="mt-2 block line-clamp-2 break-words text-sm text-steel">{o.customerComplaint}</span>
     <span className="mt-3 flex items-center justify-between gap-2 text-xs font-bold"><span>{o.laborHours} h erfasst</span><span className="inline-flex items-center gap-1 text-signal">Öffnen <ArrowRight size={14}/></span></span>
    </button>)}</div>
    {!lane.orders.length&&<p className="rounded-md border border-dashed border-slate-200 px-3 py-2 text-xs text-steel dark:border-white/10">Keine Aufträge</p>}
   </section>)}
  </div>
 </section>;
}
