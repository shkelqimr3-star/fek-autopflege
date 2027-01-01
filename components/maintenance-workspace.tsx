"use client";
import {useRef,useState,type FormEvent} from "react";
import {CalendarCheck,Check,ArrowRight,Plus} from "lucide-react";
import {displayPlate,number} from "@/lib/format";
import {serviceCategories,berlinToday} from "@/lib/vehicle-service-history";
import {planTiming,timingLabels,type MaintenancePlan,type Timing} from "@/lib/maintenance-plan";
import type {Vehicle} from "@/lib/workshop-types";
const dateText=(s:string)=>s.split("-").reverse().join(".");
const tone=(status:Timing)=>status==="overdue"?"text-red-600 dark:text-red-300":status==="due"||status==="upcoming"?"text-amber-700 dark:text-amber-300":status==="unknown"?"text-steel":"text-emerald-700 dark:text-emerald-300";
function Details({plan,mileage}:{plan:MaintenancePlan;mileage:number|null}){
 const status=planTiming(plan,mileage);
 return <>
  <div className="flex flex-wrap justify-between gap-2"><h3 className="font-black break-words">{plan.category}</h3><span className={"text-sm font-bold "+tone(status)}>{timingLabels[status]}</span></div>
  <div className="mt-2 grid grid-cols-2 gap-2 text-sm"><div>Datum <strong className="block">{plan.dueDate?dateText(plan.dueDate):"–"}</strong></div><div>Kilometer <strong className="block">{plan.dueMileage!==null?number.format(plan.dueMileage)+" km":"–"}</strong></div></div>
  {plan.dueMileage!==null&&mileage!=null&&mileage>0&&plan.active&&<p className="mt-1 text-sm text-steel">{mileage>plan.dueMileage?number.format(mileage-plan.dueMileage)+" km überschritten":number.format(plan.dueMileage-mileage)+" km verbleibend"}</p>}
  {plan.intervalMonths!==null||plan.intervalKm!==null?<p className="mt-1 text-xs text-steel">Wiederholung: {[plan.intervalMonths!==null?plan.intervalMonths+" Monate":"",plan.intervalKm!==null?number.format(plan.intervalKm)+" km":""].filter(Boolean).join(" / ")}</p>:<p className="mt-1 text-xs text-steel">Einmalige Frist</p>}
  {plan.lastServiceDate&&<p className="mt-1 text-xs text-steel">Letzter erfasster Service: {dateText(plan.lastServiceDate)}{plan.lastServiceMileage!==null?" · "+number.format(plan.lastServiceMileage)+" km":""}</p>}
 </>;
}
function PlanFields({plan}:{plan?:MaintenancePlan}){
 return <div className="grid gap-3 sm:grid-cols-2">
 {!plan&&<label className="fek-form-label min-w-0 sm:col-span-2">Serviceart<select name="category" required defaultValue=""><option value="">Bitte auswählen</option>{serviceCategories.map(c=><option key={c}>{c}</option>)}</select></label>}
 <label className="fek-form-label min-w-0">Erste / nächste Fälligkeit (Datum)<input className="w-full min-w-0" name="dueDate" type="date" defaultValue={plan?.dueDate??""}/></label>
 <label className="fek-form-label min-w-0">Fällig bei (km)<input name="dueMileage" type="number" min={1} max={10000000} step={1} defaultValue={plan?.dueMileage??""}/></label>
 <label className="fek-form-label min-w-0">Wiederholung (Monate, optional)<input name="intervalMonths" type="number" min={1} max={240} step={1} defaultValue={plan?.intervalMonths??""}/></label>
 <label className="fek-form-label min-w-0">Wiederholung (km, optional)<input name="intervalKm" type="number" min={1} max={1000000} step={1} defaultValue={plan?.intervalKm??""}/></label>
 </div>;
}
export function MaintenanceWorkspace({vehicle,plans,canEdit,onChanged}:{vehicle:Vehicle;plans:MaintenancePlan[];canEdit:boolean;onChanged:()=>Promise<void>}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const lock=useRef(false);
 const pending=useRef<{key:string;id:string}|null>(null);
 async function submit(e:FormEvent<HTMLFormElement>,action:"create"|"update"|"complete",plan?:MaintenancePlan){
  e.preventDefault();if(lock.current)return;
  const form=e.currentTarget,fields=Object.fromEntries(new FormData(form));
  const values={...fields,action,vehicleId:vehicle.id,...(plan?{planId:plan.id,version:plan.version}:{})};
  const key=JSON.stringify(values);
  if(pending.current&&pending.current.key!==key){setError("Ein vorheriger Vorgang ist nicht bestätigt. Bitte dieselben Daten erneut senden oder die Ansicht neu laden.");return;}
  if(!pending.current)pending.current={key,id:crypto.randomUUID()};
  const id=pending.current.id;
  lock.current=true;setBusy(true);setError("");setNotice("");
  try{
   const response=await fetch("/api/maintenance",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...values,...(action==="create"?{planId:id}:action==="complete"?{receiptId:id}:{})})});
   const data=await response.json();
   if(!response.ok){
    if(response.status>=400&&response.status<500&&!(response.status===409&&data.error?.startsWith("Gleichzeitige")))pending.current=null;
    throw Error(data.error||"Speichern fehlgeschlagen.");
   }
   pending.current=null;form.reset();
   setNotice(action==="complete"?"Service dokumentiert. Folgefrist aktualisiert.":"Wartungsplan gespeichert.");
   await onChanged();
  }catch(e){setError(e instanceof Error?e.message:"Dienst nicht verfügbar.");}finally{lock.current=false;setBusy(false);}
 }
 return <section className="fek-stock-panel space-y-3 min-w-0">
 <h2 className="text-xl font-black flex items-center gap-2"><CalendarCheck size={21}/> Wartungsplan</h2>
 <p className="text-sm text-steel">Fristen nach Datum oder Kilometerstand. Nur fachlich bestätigte Intervalle eintragen; keine Herstellervorgabe wird automatisch angenommen.</p>
 {error&&<p role="alert" className="text-sm font-bold text-red-600 break-words">{error}</p>}
 {notice&&<p role="status" className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{notice}</p>}
 {canEdit&&<details className="rounded-lg border border-slate-400/30 p-3"><summary className="cursor-pointer font-bold">Wartungsplan hinzufügen</summary><form onSubmit={e=>void submit(e,"create")} className="mt-3 space-y-3"><PlanFields/><button disabled={busy} className="fek-action primary w-full"><Plus size={17}/> Plan speichern</button></form></details>}
 {plans.map(plan=><article key={plan.id+":"+plan.version} className="rounded-lg border border-slate-400/30 p-3 space-y-2 min-w-0">
 <Details plan={plan} mileage={vehicle.mileage}/>
 {canEdit&&<><details className="rounded border border-slate-400/30 p-2"><summary className="cursor-pointer font-semibold text-sm">{plan.active?"Frist bearbeiten":"Neue Frist setzen"}</summary><form className="mt-3 space-y-3" onSubmit={e=>void submit(e,"update",plan)}><PlanFields plan={plan}/><button className="fek-action secondary w-full" disabled={busy}>Änderungen speichern</button></form></details>
 {plan.active&&<details className="rounded border border-slate-400/30 p-2"><summary className="cursor-pointer font-semibold text-sm">Service durchgeführt</summary><form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={e=>void submit(e,"complete",plan)}>
 <label className="fek-form-label min-w-0">Servicedatum<input className="w-full min-w-0" type="date" name="serviceDate" required defaultValue={berlinToday()} max={berlinToday()}/></label>
 <label className="fek-form-label min-w-0">Kilometerstand beim Service<input type="number" name="mileage" min={plan.intervalKm!==null?1:0} max={10000000} step={1} required={plan.intervalKm!==null} defaultValue={vehicle.mileage!=null&&vehicle.mileage>0?vehicle.mileage:""}/></label>
 <label className="fek-form-label min-w-0 sm:col-span-2">Durchgeführte Arbeiten<textarea name="description" rows={2} required maxLength={2000}/></label>
 <label className="fek-form-label min-w-0 sm:col-span-2">Werkstatt (optional)<input name="workshop" maxLength={160}/></label>
 <button className="fek-action primary sm:col-span-2" disabled={busy}><Check size={17}/> Service bestätigen</button>
 <p className="text-xs text-steel sm:col-span-2">Erstellt einen Historieneintrag, berechnet Folgefristen bei Wiederholung und lässt aktuellen Kilometerstand und Lager unverändert.</p>
 </form></details>}</>}
 </article>)}
 {!plans.length&&<p className="text-sm text-steel">Für dieses Fahrzeug ist noch kein Wartungsplan hinterlegt.</p>}
 </section>;
}
export function MaintenanceOverview({plans,vehicles,onOpenVehicle}:{plans:MaintenancePlan[];vehicles:Vehicle[];onOpenVehicle:(id:string)=>void}){
 const [filter,setFilter]=useState("due");
 const byId=new Map(vehicles.map(v=>[v.id,v]));
 const items=plans.flatMap(plan=>{const vehicle=byId.get(plan.vehicleId);return vehicle?[{plan,vehicle,status:planTiming(plan,vehicle.mileage)}]:[]});
 const due=items.filter(i=>["overdue","due","upcoming"].includes(i.status));
 const visible=filter==="due"?due:filter==="unknown"?items.filter(i=>i.status==="unknown"):items;
 const rank:Record<Timing,number>={overdue:0,due:1,upcoming:2,unknown:3,later:4,completed:5};
 return <section className="fek-stock-panel mb-4 space-y-3"><h2 className="text-xl font-black">Wartungsfristen</h2><p className="text-sm text-steel">Datum und Kilometerstand · 30 Tage oder 1.000 km Vorlauf.</p>
 <div className="flex flex-wrap gap-2">{[["due","Fällig / bald ("+due.length+")"],["unknown","km fehlt"],["all","Alle ("+items.length+")"]].map(([id,label])=><button key={id} onClick={()=>setFilter(id)} aria-pressed={filter===id} className={"fek-action "+(filter===id?"primary":"secondary")}>{label}</button>)}</div>
 {visible.sort((a,b)=>rank[a.status]-rank[b.status]).map(({plan,vehicle})=><article key={plan.id} className="rounded-lg border border-slate-400/30 p-3 min-w-0"><p className="text-sm font-bold text-steel break-words">{displayPlate(vehicle.licensePlate)} · {vehicle.brand} {vehicle.model}</p><Details plan={plan} mileage={vehicle.mileage}/><button className="fek-action secondary w-full mt-2" onClick={()=>onOpenVehicle(vehicle.id)}>Fahrzeugakte <ArrowRight size={17}/></button></article>)}
 {!visible.length&&<p className="text-sm text-steel">Keine Wartungsfristen in dieser Ansicht.</p>}</section>;
}
