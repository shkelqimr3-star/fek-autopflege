"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {X,Save,Package,Plus,Trash2} from "lucide-react";
import {VehicleVinLookup} from "@/components/vehicle-vin-lookup";
import {VehicleRegistrationScan} from "@/components/vehicle-registration-scan";
import {applyRegistrationToForm} from "@/lib/vehicle-registration";
import {currency} from "@/lib/format";
import {PartFitmentLookup} from "./part-fitment-lookup";
import type {Vehicle,WorkOrder} from "@/lib/workshop-types";
import type {Part} from "@/components/inventory";

export type EditorField={name:string;label:string;value:string|number|boolean|null|undefined;type?:string;required?:boolean;options?:{value:string;label:string}[]};
export function RecordEditor({title,subtitle,fields,onSave,onClose,scanVehicle=false}:{scanVehicle?:boolean;title:string;subtitle?:string;fields:EditorField[];onSave:(values:Record<string,string>)=>Promise<void>;onClose:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const lock=useRef(false);
 const formRef=useRef<HTMLFormElement>(null);
 useEffect(()=>{const prev=document.body.style.overflow;document.body.style.overflow="hidden";const close=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!lock.current)onClose()};window.addEventListener("keydown",close);return()=>{document.body.style.overflow=prev;window.removeEventListener("keydown",close)}},[onClose]);
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError("");const fd=new FormData(e.currentTarget);const values=Object.fromEntries(fd) as Record<string,string>;for(const f of fields)if(f.type==="checkbox")values[f.name]=String(fd.has(f.name));try{await onSave(values);onClose()}catch(e){setError(e instanceof Error?e.message:"Speichern fehlgeschlagen.")}finally{lock.current=false;setBusy(false)}}
 return <div className="fek-create-overlay fixed inset-0 z-[80] grid place-items-center bg-black/50 px-4 backdrop-blur-sm"><form ref={formRef} onSubmit={submit} role="dialog" aria-modal="true" aria-label={title} className="fek-create-dialog fek-stock-panel w-full max-w-2xl overflow-auto">
 <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-black">{title}</h2>{subtitle&&<p className="mt-1 text-sm text-steel">{subtitle}</p>}</div><button type="button" disabled={busy} onClick={onClose} className="fek-action secondary" aria-label="Schließen"><X size={20}/></button></div>
 {scanVehicle&&<div className="mt-4"><VehicleVinLookup initialVin={String(fields.find(f=>f.name==="vin")?.value??"")} onApply={values=>applyRegistrationToForm(formRef.current,values)}/><details className="mb-3"><summary className="cursor-pointer text-sm font-bold">Alternativ: Fahrzeugschein fotografieren</summary><div className="mt-2"><VehicleRegistrationScan onApply={values=>applyRegistrationToForm(formRef.current,values)}/></div></details></div>}
 <div className="mt-5 grid gap-3 sm:grid-cols-2">{fields.map(f=><label key={f.name} className={"fek-form-label "+(f.type==="textarea"||f.type==="checkbox"?"sm:col-span-2":"")}>{f.type==="checkbox"?<span className="flex items-center gap-2"><input name={f.name} type="checkbox" defaultChecked={Boolean(f.value)}/>{f.label}</span>:<>{f.label}{f.options?<select className="fek-edit-input" name={f.name} defaultValue={String(f.value??"")} required={f.required}>{f.options.map(o=><option value={o.value} key={o.value}>{o.label}</option>)}</select>:f.type==="textarea"?<textarea name={f.name} rows={3} className="fek-edit-input" defaultValue={String(f.value??"")} required={f.required}/>:<input name={f.name} type={f.type??"text"} defaultValue={f.type==="date"?String(f.value??"").slice(0,10):String(f.value??"")} required={f.required} min={f.type==="number"?0:undefined} step={f.name==="laborHours"?"0.01":undefined}/>}</>}</label>)}</div>
 {error&&<p className="mt-4 rounded-md bg-red-50 p-3 text-sm font-bold text-red-700 dark:bg-red-950 dark:text-red-200" role="alert">{error}</p>}
 <div className="mt-5 flex gap-2"><button type="button" disabled={busy} onClick={onClose} className="fek-action secondary flex-1">Abbrechen</button><button disabled={busy} className="fek-action primary flex-1"><Save size={17}/>{busy?"Speichern…":"Speichern"}</button></div></form></div>
}
type Material={id:string;name:string;quantity:number;unitPrice:number;partId?:string|null};
export function OrderMaterials({items,parts,editable,vehicle,orders=[],onSave}:{items:Material[];parts:Part[];editable:boolean;vehicle?:Vehicle;orders?:WorkOrder[];onSave:(values:Record<string,string>)=>Promise<void>}){
 const [partId,setPartId]=useState(""),[qty,setQty]=useState("1"),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const pending=useRef(false);
 const bookingKey=useRef<{partId:string;qty:string;id:string}|null>(null);
 const chosen=parts.find(p=>p.id===partId);
 const total=items.reduce((n,p)=>n+p.quantity*p.unitPrice,0);
 async function book(values:Record<string,string>){if(pending.current)return;pending.current=true;setBusy(true);setError("");try{await onSave(values);bookingKey.current=null;setPartId("");setQty("1")}catch(e){setError(e instanceof Error?e.message:"Buchung fehlgeschlagen.")}finally{pending.current=false;setBusy(false)}}
 return <div className="fek-order-material mt-4"><div className="flex items-center gap-2"><Package size={18}/><h3 className="font-black text-sm">Material & Ersatzteile</h3></div>
 {items.length?<div className="mt-2 grid gap-2">{items.map(p=><div key={p.id} className="flex items-center justify-between gap-2 text-sm"><div className="min-w-0"><strong className="break-words">{p.name}</strong><p className="text-xs text-steel">{p.quantity} × {currency.format(p.unitPrice)}</p></div><strong className="whitespace-nowrap">{currency.format(p.quantity*p.unitPrice)}</strong>{editable&&p.id.startsWith("material-")&&p.partId&&<button type="button" className="fek-action secondary" disabled={busy} title="Material zurückbuchen" aria-label="Material zurückbuchen" onClick={()=>{if(window.confirm("Material zurück ins Lager buchen?"))void book({returnMaterial:p.id})}}><Trash2 size={16}/></button>}</div>)}</div>:<p className="mt-2 text-sm text-steel">Noch kein Material gebucht.</p>}
 <div className="mt-3 flex justify-between border-t border-slate-200 pt-2 font-bold text-sm dark:border-white/10"><span>Materialwert (VK)</span><span>{currency.format(total)}</span></div>
 {editable&&vehicle&&<PartFitmentLookup key={vehicle.id} vehicle={vehicle} parts={parts} orders={orders} onSelectPart={id=>{setPartId(id);setQty("1");}} selectLabel="Für Materialauswahl übernehmen" availableOnly/>}
 {editable&&<form className="mt-3 grid gap-2" onSubmit={e=>{e.preventDefault();if(chosen&&Number(qty)>0&&Number(qty)<=chosen.quantity){if(bookingKey.current?.partId!==partId||bookingKey.current?.qty!==qty)bookingKey.current={partId,qty,id:"material-"+crypto.randomUUID()};void book({materialPartId:partId,materialQuantity:qty,materialId:bookingKey.current.id})}}}><label className="fek-form-label">Artikel aus Lager<select className="fek-edit-input" required value={partId} onChange={e=>{setPartId(e.target.value);setQty("1")}}><option value="">Artikel auswählen</option>{parts.filter(p=>p.quantity>0).map(p=><option key={p.id} value={p.id}>{p.name} · {p.quantity} Stk.</option>)}</select></label><div className="grid grid-cols-[90px_1fr] gap-2 items-end"><label className="fek-form-label">Menge<input type="number" value={qty} min="1" max={chosen?.quantity||1} required onChange={e=>setQty(e.target.value)}/></label><button disabled={busy||!chosen} className="fek-action primary"><Plus size={17}/> {busy?"Buchen…":"Material buchen"}</button></div><p className="text-xs text-steel">Die Menge wird automatisch vom Lagerbestand abgezogen.</p></form>}
 {error&&<p role="alert" className="mt-2 text-sm font-bold text-red-600 dark:text-red-300">{error}</p>}</div>
}
