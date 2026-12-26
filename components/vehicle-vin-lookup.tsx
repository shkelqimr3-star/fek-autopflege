"use client";
import {useEffect,useRef,useState} from "react";
import {Search,Check} from "lucide-react";
import {normalizeVin,vinPattern,vinLookupRequest,type VinLookupResult} from "@/lib/vin-lookup";
import {registrationLabels,type RegistrationFields,type RegistrationKey} from "@/lib/vehicle-registration";

export function VehicleVinLookup({onApply,initialVin=""}:{onApply:(fields:RegistrationFields)=>void;initialVin?:string}){
 const [vin,setVin]=useState(initialVin),[busy,setBusy]=useState(false),[error,setError]=useState(""),[result,setResult]=useState<VinLookupResult|null>(null),[applied,setApplied]=useState(false),[selected,setSelected]=useState("");
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>{pending.current?.abort();},[]);
 const pattern=vinPattern(vin);
 async function lookup(full:boolean){
  const payload=vinLookupRequest(vin,full);
  if(!payload||pending.current)return;
  const controller=new AbortController();pending.current=controller;setBusy(true);setError("");setResult(null);setApplied(false);setSelected("");
  try{
   const r=await fetch("/api/vin-lookup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),signal:controller.signal});
   const data=await r.json();if(!r.ok)throw Error(data.error||"FIN-Suche fehlgeschlagen.");
   if(!controller.signal.aborted)setResult(data as VinLookupResult);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"FIN-Dienst momentan nicht erreichbar.");}
  finally{if(pending.current===controller){pending.current=null;setBusy(false);}}
 }
 const candidate=selected!==""?result?.candidates?.[Number(selected)]:undefined;
 const fields=candidate?.fields??result?.fields??{};
 const keys=(Object.keys(fields) as RegistrationKey[]).filter(k=>fields[k]&&registrationLabels[k]);
 return <section className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
  <div className="flex items-center gap-2"><Search size={20} className="text-signal"/><h3 className="font-black">Fahrzeug per FIN finden</h3></div>
  <label className="mt-3 block text-sm font-bold">FIN / VIN (Feld E)
   <input type="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={24} className="fek-edit-input mt-1 w-full" placeholder="17 Zeichen eingeben" value={vin} disabled={busy} onChange={e=>{setVin(normalizeVin(e.target.value));setResult(null);setError("");setApplied(false);setSelected("");}}/>
  </label>
  <p className="mt-1 text-xs text-steel">{normalizeVin(vin).length}/17 Zeichen · Keine I, O oder Q</p>
  <p className="mt-2 text-xs text-steel">Die vollständige FIN wird bei der ersten Suchoption an AutoRef (Europa) übermittelt, falls aktiviert. NHTSA vPIC erhält ausschließlich ein maskiertes FIN-Muster. Für die Suche ohne Seriennummer bitte die zweite Option wählen.</p>
  <button type="button" className="fek-action primary mt-3 w-full" disabled={busy||!pattern} onClick={()=>void lookup(true)}><Search size={17}/>{busy?"Fahrzeug wird gesucht …":"Mit vollständiger FIN suchen"}</button>
  <button type="button" className="fek-action secondary mt-2 w-full" disabled={busy||!pattern} onClick={()=>void lookup(false)}>Nur mit FIN-Muster suchen</button>
  {error&&<p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
  {result&&<div className="mt-3 rounded border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-slate-900">
   <strong>{keys.length||result.candidates?.length?"Gefundene Angaben · bitte prüfen":"Keine eindeutigen Fahrzeugdaten gefunden"}</strong><p className="mt-1 text-xs text-steel">Quelle: {result.source}</p>{result.notice&&<p role="status" className="mt-2 text-xs text-steel">{result.notice}</p>}
   <p className="mt-1 text-xs text-steel">Unverbindliche Modellinformationen, keine exakte Ausstattungs- oder Teilezuordnung. Fehlende Werte manuell ergänzen.</p>
   {!!result.candidates?.length&&<label className="mt-3 block text-sm font-bold">Mögliche Fahrzeugvarianten ({result.candidates.length})
    <select value={selected} onChange={e=>{setSelected(e.target.value);setApplied(false);}} className="fek-edit-input mt-1 w-full">
     <option value="">Nur gemeinsame Angaben verwenden</option>
     {result.candidates.map((c,i)=><option value={i} key={i}>{c.label}</option>)}
    </select>
    <span className="mt-1 block text-xs font-normal text-steel">Variante nur auswählen, wenn sie mit dem Fahrzeugschein übereinstimmt.</span>
   </label>}
   {keys.length>0&&<dl className="mt-3 grid grid-cols-2 gap-2">{keys.map(k=><div key={k} className="min-w-0"><dt className="text-xs text-steel">{registrationLabels[k]}</dt><dd className="break-words font-bold text-sm">{fields[k]}</dd></div>)}</dl>}
   {result.modelYear&&<p className="mt-2 text-xs text-steel">Modelljahr: {result.modelYear} (nicht automatisch Baujahr oder Erstzulassung)</p>}
   {(candidate?.referenceYear||result.referenceYear)&&<p className="mt-2 text-xs text-steel">Referenzjahr: {candidate?.referenceYear||result.referenceYear} (keine individuelle Erstzulassung)</p>}
   {result.limited&&!result.candidates?.length&&<p className="mt-2 text-xs font-bold text-steel">Für diese Suche fehlen Fahrzeugdaten.</p>}
  </div>}
  {pattern&&!busy&&<button type="button" className="fek-action secondary mt-3 w-full" onClick={()=>{onApply({...fields,vin:normalizeVin(vin)});setApplied(true);}}><Check size={17}/>{applied?"Übernommen – unten prüfen":keys.length?"FIN und geprüfte Daten übernehmen":"FIN übernehmen · Daten manuell ergänzen"}</button>}
 </section>;
}
