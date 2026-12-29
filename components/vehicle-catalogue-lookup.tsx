"use client";
import {useEffect,useRef,useState} from "react";
import {Car,Search,Upload,Check} from "lucide-react";
import {catalogueQuery,matchesCatalogue,parseEeaCsv,catalogueEntryLabel,catalogueYearLabel,cataloguePowerLabel,uniqueCatalogue,type CatalogueEntry,type CatalogueQuery} from "@/lib/vehicle-catalogue";
import {registrationLabels,type RegistrationFields,type RegistrationKey} from "@/lib/vehicle-registration";
const empty={brand:"",model:"",hsn:"",tsn:"",powerKw:"",year:"",fuelType:"",displacementCc:""};
const eeaUrl="https://co2cars.apps.eea.europa.eu/Mp";
function openCatalogue():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{const r=indexedDB.open("fek-public-vehicle-catalogue",1);r.onupgradeneeded=()=>r.result.createObjectStore("data");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
}
async function readImport():Promise<CatalogueEntry[]>{
 const db=await openCatalogue();return new Promise((resolve,reject)=>{const tx=db.transaction("data","readonly"),r=tx.objectStore("data").get("eea");r.onsuccess=()=>resolve(Array.isArray(r.result)?r.result:[]);r.onerror=()=>reject(r.error);tx.oncomplete=()=>db.close();tx.onabort=()=>db.close();});
}
async function storeImport(rows:CatalogueEntry[]){
 const db=await openCatalogue();return new Promise<void>((resolve,reject)=>{const tx=db.transaction("data","readwrite");tx.objectStore("data").put(rows,"eea");tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};});
}
export function VehicleCatalogueLookup({vin,onApply}:{vin:string;onApply:(fields:RegistrationFields)=>void}){
 const [query,setQuery]=useState(empty),[imported,setImported]=useState<CatalogueEntry[]>([]),[busy,setBusy]=useState(false),[importBusy,setImportBusy]=useState(false),[error,setError]=useState(""),[importStatus,setImportStatus]=useState(""),[results,setResults]=useState<CatalogueEntry[]|null>(null),[truncated,setTruncated]=useState(false),[selected,setSelected]=useState(""),[applied,setApplied]=useState(false),[usedVin,setUsedVin]=useState("");
 const [sharedCount,setSharedCount]=useState<number|null>(null);
 const latestVin=useRef(vin);latestVin.current=vin;
 const lock=useRef(false),pending=useRef<AbortController|null>(null),fileRef=useRef<HTMLInputElement>(null);
 useEffect(()=>{let mounted=true;readImport().then(rows=>{if(mounted)setImported(rows)}).catch(()=>{if(mounted)setImportStatus("Lokaler CSV-Speicher nicht verfügbar.");});return()=>{mounted=false;pending.current?.abort();}},[]);
 const validVin=/^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
 useEffect(()=>{if(usedVin&&usedVin!==vin){setResults(null);setSelected("");setApplied(false);setUsedVin("");}},[vin,usedVin]);
 async function lookup(byVin:boolean){
  if(lock.current)return;setError("");setResults(null);setSelected("");setApplied(false);setTruncated(false);
  let q:CatalogueQuery;try{q=catalogueQuery(byVin?{prefix:vin.slice(0,10)}:query)}catch(e){setError(e instanceof Error?e.message:"Suchangaben prüfen.");return;}
  setUsedVin(byVin?vin:"");lock.current=true;setBusy(true);const controller=new AbortController();pending.current=controller;
  // EEA contains model specifications, NOT individual VIN or HSN/TSN mappings.
  const local=byVin||q.hsn||q.tsn?[]:imported.filter(e=>matchesCatalogue(e,q));
  let rows:CatalogueEntry[]=[],limited=false;
  try{
   const r=await fetch("/api/vehicle-catalogue",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(q),signal:controller.signal});
   const data=await r.json();if(!r.ok)throw Error(data.error||"Werkstattkatalog nicht verfügbar.");
   rows=data.candidates??[];limited=!!data.truncated;if(Number.isInteger(data.sharedCount))setSharedCount(data.sharedCount);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Werkstattkatalog nicht verfügbar.");}
  finally{if(!controller.signal.aborted){if(!byVin||latestVin.current===vin){const combined=uniqueCatalogue([...rows,...local]);setResults(combined.slice(0,100));setTruncated(limited||combined.length>100);}setBusy(false);}lock.current=false;if(pending.current===controller)pending.current=null;}
 }
 async function importCsv(file:File){
  if(importBusy)return;setImportBusy(true);setImportStatus("");
  try{if(file.size>20_000_000)throw Error("CSV zu groß (max. 20 MB). Bitte EEA-Export filtern.");const rows=parseEeaCsv(await file.text());await storeImport(rows);setImported(rows);setResults(null);setSelected("");setApplied(false);setImportStatus(rows.length.toLocaleString("de-DE")+" Varianten lokal gespeichert.");}
  catch(e){setImportStatus(e instanceof Error?e.message:"CSV konnte nicht gespeichert werden.");}
  finally{setImportBusy(false);if(fileRef.current)fileRef.current.value="";}
 }
 const entry=selected!==""?results?.[Number(selected)]:undefined;
 return <section className="mb-4 min-w-0 rounded-lg border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-slate-900">
  <div className="flex items-center gap-2"><Car size={19} className="text-signal"/><h3 className="font-black">F.E.K Fahrzeugkatalog</h3></div>
  <p className="mt-1 text-xs text-steel">Kostenlos · gemeinsamer Fahrzeugkatalog und Werkstattbestand{sharedCount!==null?" · "+sharedCount.toLocaleString("de-DE")+" öffentliche Katalogeinträge":""}. Keine Übermittlung an AutoRef.</p>
  <button type="button" className="fek-action primary mt-3 w-full" disabled={!validVin||busy||importBusy} onClick={()=>void lookup(true)}><Search size={17}/> {busy?"Suche läuft …":"FIN im eigenen Bestand suchen"}</button>
  <p className="mt-1 text-xs text-steel">FIN-Muster (10 Zeichen) wird nur im eigenen System gesucht. Ein passendes Muster ist kein Nachweis der genauen Fahrzeugvariante.</p>
  <details className="mt-3">
   <summary className="cursor-pointer text-sm font-bold">Nach HSN/TSN oder technischen Daten suchen</summary>
   <div className="mt-3 grid grid-cols-2 gap-2">
    {(["brand","model","hsn","tsn","powerKw","displacementCc","year","fuelType"] as const).map(key=><label key={key} className="min-w-0 text-xs font-bold">{({brand:"Marke",model:"Modell",hsn:"HSN (2.1)",tsn:"TSN (2.2)",powerKw:"Leistung kW",displacementCc:"Hubraum cm³",year:"Baujahr / Referenzjahr",fuelType:"Kraftstoff"})[key]}<input className="fek-edit-input mt-1 w-full min-w-0" value={query[key]} maxLength={key==="hsn"?4:key==="tsn"?8:key==="year"?4:60} inputMode={["hsn","year","powerKw","displacementCc"].includes(key)?"numeric":undefined} disabled={busy} onChange={e=>{setQuery({...query,[key]:e.target.value});setResults(null);setSelected("");setApplied(false);}}/></label>)}
   </div>
   <button type="button" className="fek-action secondary mt-3 w-full" disabled={busy||importBusy} onClick={()=>void lookup(false)}><Search size={16}/> Katalog durchsuchen</button>
  </details>
  {error&&<p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
  {results&&<div className="mt-3 rounded-lg border border-slate-200 p-3 dark:border-white/10">
   <p role="status" className="text-sm font-bold">{results.length} mögliche Modelle / Varianten{truncated?" (Auswahl begrenzt – bitte Suche eingrenzen)":""}</p>
   {!results.length?<p className="mt-2 text-xs text-steel">Keine passenden Daten im eigenen Katalog. Technische Daten eingeben oder kostenfreie FIN-Ersatzsuche verwenden.</p>:<>
    <label className="mt-2 block text-sm font-bold">Modell oder Variante auswählen<select className="fek-edit-input mt-1 w-full min-w-0" value={selected} onChange={e=>{setSelected(e.target.value);setApplied(false);}}><option value="">Bitte mit Fahrzeugschein abgleichen</option>{results.map((c,i)=><option key={i} value={i}>{catalogueEntryLabel(c)}</option>)}</select></label>
    {entry&&<><dl className="mt-2 grid grid-cols-2 gap-2 text-sm">{(Object.keys(entry.fields) as RegistrationKey[]).map(k=><div key={k} className="min-w-0"><dt className="text-xs text-steel">{registrationLabels[k]}</dt><dd className="break-words font-bold">{entry.fields[k]}</dd></div>)}</dl>{entry.engine&&<p className="mt-2 text-xs text-steel">Motorangabe: {entry.engine}</p>}{entry.publicInfo&&<div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2 text-sm dark:bg-white/5">
     {entry.publicInfo.generation&&<div className="min-w-0"><span className="block text-xs text-steel">Modellreihe</span><strong className="break-words">{entry.publicInfo.generation}</strong></div>}
     {entry.publicInfo.variant&&<div className="min-w-0"><span className="block text-xs text-steel">Variante</span><strong className="break-words">{entry.publicInfo.variant}</strong></div>}
     <div><span className="block text-xs text-steel">Bauzeit (Katalog)</span><strong>{catalogueYearLabel(entry)}</strong></div>
     {cataloguePowerLabel(entry)&&<div><span className="block text-xs text-steel">Leistung im Katalog</span><strong className="break-words">{cataloguePowerLabel(entry)}</strong></div>}
     {!!entry.publicInfo.fuelOptions?.length&&<div><span className="block text-xs text-steel">Verfügbare Antriebe</span><strong>{entry.publicInfo.fuelOptions.join(", ")}</strong></div>}
     {entry.publicInfo.seats&&<div><span className="block text-xs text-steel">Sitze (Beispiel)</span><strong>{entry.publicInfo.seats}</strong></div>}
    </div>}
    <p className="mt-2 text-xs text-steel">Quelle: {entry.publicInfo?<><a className="font-bold underline" href={entry.publicInfo.sourceUrl} target="_blank" rel="noreferrer">{entry.source}</a> · <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></>:entry.source==="EEA"?"European Environment Agency (EEA), CO₂-Pkw-Datensatz":"Erfasste Werkstattfahrzeuge"}. {entry.publicInfo?"Katalogangaben können abweichen; Beispielmotoren und umgerechnete Leistungswerte werden nicht übernommen.":("Referenzjahr: "+(entry.referenceYear??"unbekannt")+".")} Nicht als Erstzulassung, exakte Ausstattung oder Teilefreigabe verwenden.</p><button type="button" className="fek-action secondary mt-3 w-full" onClick={()=>{onApply({...entry.fields,...(usedVin&&usedVin===vin?{vin}: {})});setApplied(true);}}><Check size={16}/>{applied?"Übernommen – unten prüfen":"Geprüfte Angaben übernehmen"}</button></>}
   </>}
  </div>}
  <details className="mt-3 border-t border-slate-200 pt-3 dark:border-white/10">
   <summary className="cursor-pointer text-sm font-bold">Zusätzlicher EEA-Gerätekatalog · {imported.length.toLocaleString("de-DE")} Varianten</summary>
   <p className="mt-2 text-xs text-steel">Beim <a href={eeaUrl} target="_blank" rel="noreferrer" className="font-bold underline">EEA-Datenportal</a> Pkw-Daten filtern und als CSV exportieren. Nur technische Felder werden übernommen. Maximal 20 MB / 50.000 Varianten; jeder Import ersetzt den vorherigen Gerätebestand. Kein Upload an den Server.</p>
   <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={e=>{const f=e.target.files?.[0];if(f)void importCsv(f);}}/>
   <button type="button" className="fek-action secondary mt-2 w-full" disabled={importBusy||busy} onClick={()=>fileRef.current?.click()}><Upload size={16}/>{importBusy?"CSV wird gelesen …":"EEA-CSV auswählen"}</button>
   <p className="mt-2 text-xs text-steel">Dieser Zusatzimport ist gerätebezogen. Der öffentliche F.E.K Katalog ist auf allen Geräten verfügbar. EEA-Daten enthalten keine FIN- oder HSN/TSN-Zuordnung. Nur zur Modellsuche.</p>
   {!!imported.length&&<button type="button" className="mt-2 text-xs font-bold underline" disabled={importBusy||busy} onClick={async()=>{if(!window.confirm("Importierten EEA-Katalog auf diesem Gerät entfernen?"))return;setImportBusy(true);try{await storeImport([]);setImported([]);setResults(null);setSelected("");setApplied(false);setImportStatus("Gerätekatalog entfernt.");}catch{setImportStatus("Löschen fehlgeschlagen.");}finally{setImportBusy(false);}}}>Gerätekatalog entfernen</button>}
   {importStatus&&<p role="status" className="mt-2 text-xs font-bold">{importStatus}</p>}
  </details>
 </section>;
}
