"use client";
import { useRef, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { berlinToday, serviceCategories, type ServiceEntry } from "@/lib/vehicle-service-history";

export function VehicleServiceEditor({vehicleId,onAdded}:{vehicleId:string;onAdded:(entry:ServiceEntry)=>void}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const pending=useRef<{key:string;id:string}|null>(null);
 const lock=useRef(false);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current)return;
  const form=e.currentTarget;
  const values=Object.fromEntries(new FormData(form)) as Record<string,string>;
  const key=JSON.stringify(values);
  if(pending.current&&pending.current.key!==key){setError("Der vorherige Eintrag ist noch nicht bestätigt. Bitte dieselben Daten erneut senden.");return;}
  if(!pending.current)pending.current={key,id:crypto.randomUUID()};
  lock.current=true;setBusy(true);setError("");setNotice("");
  try{
   const response=await fetch("/api/vehicle-history",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...values,vehicleId,id:pending.current.id})});
   const data=await response.json();
   if(!response.ok){
    if(response.status>=400&&response.status<500)pending.current=null;
    throw Error(data.error||"Speichern fehlgeschlagen.");
   }
   pending.current=null;onAdded(data.entry);form.reset();setNotice("Serviceeintrag gespeichert.");
  }catch(e){setError(e instanceof Error?e.message:"Verbindung fehlgeschlagen. Bitte erneut versuchen.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <details className="mt-4 rounded-lg border border-slate-400/30 p-3">
 <summary className="cursor-pointer font-bold">Früheren Service / Fremdarbeit erfassen</summary>
 <p className="mt-2 text-sm text-steel">Manueller Eintrag ohne automatische Lagerbuchung, Rechnung oder Änderung des aktuellen Kilometerstands.</p>
 <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-2">
 <label className="fek-form-label min-w-0">Servicedatum<input className="min-w-0 w-full" type="date" name="serviceDate" required max={berlinToday()} defaultValue={berlinToday()}/></label>
 <label className="fek-form-label min-w-0">Serviceart<select className="min-w-0 w-full" name="category" required><option value="">Bitte auswählen</option>{serviceCategories.map(c=><option key={c}>{c}</option>)}</select></label>
 <label className="fek-form-label min-w-0">Kilometerstand (optional)<input name="mileage" type="number" min={0} max={10000000} step={1} placeholder="km"/></label>
 <label className="fek-form-label min-w-0">Ausführende Werkstatt (optional)<input name="workshop" maxLength={160}/></label>
 <label className="fek-form-label min-w-0 sm:col-span-2">Durchgeführte Arbeiten<textarea name="description" rows={3} required maxLength={2000}/></label>
 <button className="fek-action primary sm:col-span-2" disabled={busy}><Plus size={18}/> Service speichern</button>
 </form>
 {error&&<p role="alert" className="mt-2 text-sm text-red-600 font-bold break-words">{error}</p>}
 {notice&&<p role="status" className="mt-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">{notice}</p>}
 </details>;
}
