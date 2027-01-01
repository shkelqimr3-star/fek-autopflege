"use client";
import { germanCount } from "@/lib/german-count";
import {useState} from "react";
import {Search,Package,Download,CheckCircle2} from "lucide-react";
import type {Vehicle,WorkOrder} from "@/lib/workshop-types";
import {referenceTypes,referenceLabels,lookupPartReference,priorPartBookings,canConfirmPart,fitmentProtocol,hasVehicleIdentification,type FitmentPart,type ReferenceType,type PartReference} from "@/lib/part-fitment";

export function PartFitmentLookup({vehicle,parts,orders,onSelectPart,selectLabel="Artikel öffnen",availableOnly=false,onOpenOrder}:{vehicle:Vehicle;parts:FitmentPart[];orders:WorkOrder[];onSelectPart?:(id:string)=>void;selectLabel?:string;availableOnly?:boolean;onOpenOrder?:(id:string)=>void}){
 const [type,setType]=useState<ReferenceType>("oeNumber"),[code,setCode]=useState(""),[maker,setMaker]=useState("");
 const [query,setQuery]=useState<PartReference|null>(null),[selected,setSelected]=useState(""),[source,setSource]=useState(""),[checked,setChecked]=useState(false);
 const result=query?lookupPartReference(parts,query):null;
 const part=result?.matches.find(p=>p.id===selected);
 const evidence={source,confirmed:checked};
 const confirmed=!!(part&&query&&canConfirmPart(vehicle,part,query,evidence));
 const history=priorPartBookings(parts,orders,vehicle);
 const reset=()=>{setQuery(null);setSelected("");setSource("");setChecked(false);};
 const search=()=>{setSelected("");setSource("");setChecked(false);setQuery({type,code,manufacturer:maker});};
 const downloadable=()=>{if(!part||!query||!confirmed)return;const url=URL.createObjectURL(new Blob([fitmentProtocol(vehicle,part,query,evidence,new Date())],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="FEK-Teilepruefung.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const action=(p:FitmentPart)=>onSelectPart&&<button type="button" className="fek-action secondary w-full" disabled={availableOnly&&p.quantity<=0} onClick={()=>onSelectPart(p.id)}>{selectLabel}</button>;
 return <details className="fek-stock-panel min-w-0 mt-3">
 <summary className="cursor-pointer font-black"><Package size={18} className="inline mr-2"/>Teileabgleich</summary>
 <div className="mt-3 grid gap-3 min-w-0">
 <p className="text-sm break-words"><strong>{vehicle.brand} {vehicle.model}</strong> · HSN/TSN: {vehicle.hsn||"–"} / {vehicle.tsn||"–"}</p>
 <p className="text-xs text-steel">OE-Nummer aus dem Hersteller- oder Lieferantenkatalog für dieses Fahrzeug eingeben. Ein Nummerntreffer oder eine frühere Buchung ist keine Teilefreigabe.</p>
 <label className="fek-form-label">Suchtyp<select className="fek-edit-input" value={type} onChange={e=>{setType(e.target.value as ReferenceType);reset();}}>{referenceTypes.map(t=><option key={t} value={t}>{referenceLabels[t]}</option>)}</select></label>
 {type==="manufacturerNumber"&&<label className="fek-form-label">Hersteller (für Prüfnachweis erforderlich)<input value={maker} maxLength={128} onChange={e=>{setMaker(e.target.value);reset();}}/></label>}
 <label className="fek-form-label">{referenceLabels[type]}<input value={code} maxLength={128} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={e=>{setCode(e.target.value);reset();}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();search();}}}/></label>
 <button type="button" className="fek-action primary w-full" disabled={!code.trim()} onClick={search}><Search size={17}/> Im Lager suchen</button>
 {result&&<div className="grid gap-2" aria-live="polite">
 <p className="font-bold text-sm">{!result.valid?"Ungültige Artikelnummer.":result.matches.length?result.matches.length+" Nummerntreffer":"Kein exakter Nummerntreffer im Lager."}</p>
 {result.matches.map(p=><div key={p.id} className="rounded-xl border border-slate-200 dark:border-white/10 p-3 grid gap-2 min-w-0">
 <strong className="break-words">{p.name}</strong><p className="text-xs text-steel break-all">SKU: {p.sku} · Bestand: {p.quantity}</p>
 <p className="text-xs font-bold text-amber-700 dark:text-amber-300">Nummer stimmt überein · Fahrzeugzuordnung offen</p>
 {action(p)}
 {(query?.type==="oeNumber"||query?.type==="manufacturerNumber")&&<button type="button" className="fek-action secondary w-full" onClick={()=>{setSelected(p.id);setSource("");setChecked(false);}}>Manuell prüfen</button>}
 </div>)}
 </div>}
 {part&&query&&<div className="rounded-xl border border-slate-200 dark:border-white/10 p-3 grid gap-2">
 <strong className="break-words">Prüfnachweis: {part.name}</strong>
 {!hasVehicleIdentification(vehicle)&&<p className="text-xs text-red-600">Zuerst FIN oder vollständige HSN/TSN in der Fahrzeugakte ergänzen.</p>}
 <label className="fek-form-label">Quelle / Beleg<input maxLength={240} placeholder="Herstellerkatalog, Belegnummer …" value={source} onChange={e=>{setSource(e.target.value);setChecked(false);}}/></label>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 shrink-0" checked={checked} onChange={e=>setChecked(e.target.checked)}/><span>Ich habe die Fahrzeugzuordnung, Motorisierung, Ausstattung und Einschränkungen anhand dieser Quelle geprüft.</span></label>
 {confirmed&&<p className="text-sm font-bold text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={16} className="inline mr-1"/>Manuell bestätigt – nur für diesen Abgleich, nicht gespeichert.</p>}
 <button type="button" disabled={!confirmed} className="fek-action secondary w-full" onClick={downloadable}><Download size={17}/> Prüfnachweis herunterladen</button>
 </div>}
 <div className="border-t border-slate-200 dark:border-white/10 pt-3 grid gap-2">
 <h3 className="font-black text-sm">Frühere Materialbuchungen</h3>
 <p className="text-xs text-steel">Nur abgeschlossene Aufträge, mit aktuell im Lager geführten Artikeln. Referenzfahrzeuge: gleiche HSN/TSN ohne bekannte technische Widersprüche. Keine Einbau- oder Kompatibilitätsbestätigung.</p>
 {!history.length&&<p className="text-sm text-steel">Keine passenden Buchungen vorhanden.</p>}
 {history.map(h=><div key={h.part.id} className="rounded-xl border border-slate-200 dark:border-white/10 p-3 grid gap-2 min-w-0"><strong className="break-words">{h.part.name}</strong><p className="text-xs text-steel break-all">SKU: {h.part.sku} · Bestand: {h.part.quantity}</p><p className="text-sm">Dieses Fahrzeug: {germanCount(h.vehicleOrders, "Auftrag", "Aufträge")} · {h.quantity} Stk.</p><p className="text-xs text-steel">Referenzfahrzeuge: {germanCount(h.referenceOrders, "Auftrag", "Aufträge")}</p>{action(h.part)}{onOpenOrder&&h.ownOrderIds.length>0&&<button className="fek-action secondary w-full" type="button" onClick={()=>onOpenOrder(h.ownOrderIds[0])}>Früheren Auftrag öffnen</button>}</div>)}
 </div>
 </div>
 </details>;
}
