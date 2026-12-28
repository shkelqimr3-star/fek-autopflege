"use client";
import {useMemo,useState} from "react";
import {BookOpen,Car,Cog,Disc3,Droplets,ExternalLink,Gauge,Search,ShieldCheck,Thermometer,Zap,Download,ChevronRight,ClipboardCheck} from "lucide-react";
import {TechnicalDiagram} from "./technical-diagram";
import {TechnicalCadViewer} from "./technical-cad-viewer";
import {AssemblyExplorer} from "./assembly-explorer";
import {WholeVehicleViewer} from "./whole-vehicle-viewer";
import {cadModelsFor,cadModels,cadCategories} from "@/lib/technical-cad-models";
import {systems,sourcePortals,searchTechnicalVehicles,canExportTechnicalSheet,technicalSheet,type TechSystem,type TechnicalVehicle} from "@/lib/technical-library";
import {displayPlate} from "@/lib/format";
import type {Vehicle} from "@/lib/workshop-types";

const icons=[Gauge,Cog,Cog,Disc3,Droplets,Thermometer,Zap];
function Fact({label,value}:{label:string;value:unknown}){return <div className="min-w-0"><span className="text-xs font-semibold text-steel">{label}</span><p className="break-words font-bold text-sm">{value?String(value):"–"}</p></div>;}
function VehicleFact({v}:{v:Vehicle}){return <div className="mt-3 rounded-xl border border-slate-200 p-3 dark:border-white/10">
 <div className="flex items-center gap-2"><Car size={18}/><strong className="break-words">{v.brand} {v.model}</strong></div>
 <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3"><Fact label="Kennzeichen" value={displayPlate(v.licensePlate)}/><Fact label="Baujahr" value={v.year}/><Fact label="Motorcode" value={v.engine}/><Fact label="HSN / TSN" value={[v.hsn,v.tsn].filter(Boolean).join(" / ")}/><Fact label="Leistung" value={v.powerKw?v.powerKw+" kW":""}/><Fact label="Kraftstoff" value={v.fuelType}/><Fact label="Hubraum" value={v.displacementCc?v.displacementCc+" cm³":""}/><Fact label="Typ / Variante" value={v.typeVariant}/><Fact label="FIN" value={v.vin?"•••• "+v.vin.slice(-4):""}/></div>
 <p className="mt-2 text-xs text-steel">Aus der internen Fahrzeugakte. Die Zeichnungen bleiben fahrzeugunabhängig.</p>
 </div>;}
function Verification({vehicle,system}:{vehicle:TechnicalVehicle|undefined;system:TechSystem}){
 const [values,setValues]=useState<Record<string,string>>({}),[source,setSource]=useState(""),[confirmed,setConfirmed]=useState(false),[check,setCheck]=useState<Record<number,boolean>>({});
 const available=canExportTechnicalSheet(vehicle,system,values,source,confirmed)&&system.questions.every((_,i)=>check[i]);
 function download(){if(!vehicle||!available)return;const blob=new Blob([technicalSheet(vehicle,system,values,source,confirmed)],{type:"text/plain;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="FEK-Technisches-Pruefblatt.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);}
 const portals=sourcePortals.slice().sort((a,b)=>Number(b.brands.includes((vehicle?.brand??"").toLowerCase()))-Number(a.brands.includes((vehicle?.brand??"").toLowerCase())));
 return <div className="grid gap-3">
 <section className="fek-stock-panel min-w-0"><h3 className="flex items-center gap-2 font-black text-lg"><ShieldCheck size={19}/> Herstellerdaten</h3>
 <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-100"><strong>Keine fahrzeugspezifischen Vorgaben hinterlegt.</strong><p className="mt-1">Drehmomente, Füllmengen, Intervalle und Reparaturabläufe müssen aus einer gültigen Herstellerinformation für die konkrete Variante stammen. Keine Schätzung.</p></div>
 <div className="mt-3 grid gap-2">{system.fields.map(f=><div key={f} className="flex flex-wrap justify-between gap-2 border-b border-slate-200 pb-2 dark:border-white/10"><span className="text-sm font-bold">{f}</span><span className="text-xs text-steel">Nicht hinterlegt</span></div>)}</div>
 </section>
 <section className="fek-stock-panel min-w-0"><h3 className="flex items-center gap-2 font-black text-lg"><BookOpen size={19}/> Offizielle Quellen</h3><p className="mt-1 text-xs text-steel">Externe Herstellerportale. Anmeldung oder Lizenz kann erforderlich sein. F.E.K übermittelt keine FIN automatisch.</p>
 <div className="mt-3 grid gap-2">{portals.map(p=><a key={p.title} href={p.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-white/10"><div className="min-w-0"><strong className="block text-sm break-words">{p.title}</strong><span className="text-xs text-steel break-words">{p.name}</span></div><ExternalLink size={17} className="shrink-0"/></a>)}</div></section>
 <section className="fek-stock-panel min-w-0"><h3 className="flex items-center gap-2 font-black text-lg"><ClipboardCheck size={19}/> Technisches Prüfblatt</h3><p className="mt-1 text-xs text-steel">Eigene Angaben aus der geprüften Originalquelle dokumentieren. Nur für diese Sitzung; keine automatische Validierung oder Datenbankspeicherung. Beim Wechsel der Baugruppe oder des Fahrzeugs werden Eingaben verworfen.</p>
 {!vehicle?<p className="mt-3 text-sm font-bold text-steel">Bitte zuerst ein Fahrzeug aus der Werkstattakte auswählen.</p>:<>
 <div className="mt-3 grid gap-2">{system.fields.map(f=><label key={f} className="fek-form-label">{f}<input maxLength={240} placeholder="Nur belegte Angabe eintragen" value={values[f]??""} onChange={e=>{setValues(prev=>({...prev,[f]:e.target.value}));setConfirmed(false);}}/></label>)}
 <label className="fek-form-label">Originalquelle / Dokumentnummer / Stand<input maxLength={240} placeholder="Hersteller, Dokument, Datum" value={source} onChange={e=>{setSource(e.target.value);setConfirmed(false);}}/></label>
 <div className="mt-1 grid gap-2">{system.questions.map((q,i)=><label key={q} className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-white/10"><input type="checkbox" className="mt-1 shrink-0" checked={!!check[i]} onChange={e=>{setCheck(prev=>({...prev,[i]:e.target.checked}));setConfirmed(false);}}/><span>{q}</span></label>)}</div>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 shrink-0" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/><span>Ich habe alle eingetragenen Werte für diese konkrete Fahrzeugvariante anhand der Originalquelle geprüft.</span></label>
 <button type="button" className="fek-action primary w-full" disabled={!available} onClick={download}><Download size={18}/> Prüfblatt herunterladen</button>
 </div></>}
 </section></div>;
}
export function TechnicalWorkspace({vehicles,initialVehicleId,onOpenVehicle}:{vehicles:Vehicle[];initialVehicleId?:string|null;onOpenVehicle?:(id:string)=>void}){
 const [id,setId]=useState(initialVehicleId??""),[query,setQuery]=useState(""),[systemId,setSystemId]=useState(systems[0].id),[component,setComponent]=useState(systems[0].components[0].id),[tab,setTab]=useState<"vehicle"|"assembly"|"cad"|"diagram"|"data">("vehicle");
 const selected=vehicles.find(v=>v.id===id);
 const matches=useMemo(()=>searchTechnicalVehicles(vehicles,query),[vehicles,query]);
 const system=systems.find(s=>s.id===systemId)??systems[0];
 const current=system.components.find(c=>c.id===component)??system.components[0];
 return <div className="grid min-w-0 gap-4">
 <section className="fek-stock-panel min-w-0">
 <div className="flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-ink text-white"><BookOpen size={22}/></span><div className="min-w-0"><h2 className="text-xl font-black tracking-tight">Technische Bibliothek</h2><p className="text-sm text-steel">{cadModels.length} 3D-Modelle · {cadCategories.length} Kategorien · technische Prüfblätter</p></div></div>
 <label className="mt-4 block fek-form-label"><span className="flex items-center gap-2"><Search size={16}/> Fahrzeug finden</span><input value={query} maxLength={80} onChange={e=>setQuery(e.target.value)} placeholder="FIN, Marke, Modell, Motorcode …" autoComplete="off" spellCheck={false}/></label>
 <label className="mt-2 block fek-form-label">Fahrzeugakte<select className="fek-edit-input" value={id} onChange={e=>setId(e.target.value)}><option value="">Allgemeine Ansicht (ohne Fahrzeug)</option>{selected&&!matches.some(v=>v.id===id)&&<option value={id}>{selected.brand} {selected.model} · {displayPlate(selected.licensePlate)}</option>}{matches.map(v=><option key={v.id} value={v.id}>{v.brand} {v.model} · {displayPlate(v.licensePlate)}</option>)}</select></label>
 <p className="mt-1 text-xs text-steel">{matches.length} Fahrzeug{matches.length===1?"":"e"} im internen Bestand. Keine externe FIN-Abfrage.</p>
 {selected&&<><VehicleFact v={selected}/>{onOpenVehicle&&<button type="button" className="fek-action secondary mt-2 w-full" onClick={()=>onOpenVehicle(selected.id)}>Fahrzeugakte öffnen <ChevronRight size={17}/></button>}</>}
 </section>

 <div className="grid grid-cols-2 sm:grid-cols-5 gap-1 min-w-0" role="group" aria-label="Ansicht">{([["vehicle","Fahrzeug 3D"],["assembly","3D-Explorer"],["cad","Bauteile 3D"],["diagram","Prinzip"],["data","Daten"]] as const).map(([key,title])=><button key={key} type="button" className={"fek-action min-w-0 !px-1 text-xs sm:text-sm "+(tab===key?"primary":"secondary")} aria-pressed={tab===key} onClick={()=>setTab(key)}>{title}</button>)}</div>
 {tab==="vehicle"?<WholeVehicleViewer key={id} vehicle={selected}/>:tab==="assembly"?<AssemblyExplorer/>:<> <section className="fek-stock-panel min-w-0"><h3 className="font-black text-lg">Baugruppen</h3><div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
 {systems.map((s,i)=>{const Icon=icons[i];return <button key={s.id} type="button" aria-pressed={s.id===system.id} className={"min-w-0 rounded-xl border p-3 text-left transition "+(s.id===system.id?"border-red-500 bg-red-50 text-red-900 dark:bg-red-950/60 dark:text-red-100":"border-slate-200 dark:border-white/10 hover:border-slate-400")} onClick={()=>{setSystemId(s.id);setComponent(s.components[0].id);setTab("cad");}}><Icon size={22} className="mb-2"/><strong className="block break-words text-sm">{s.title}</strong><span className="text-xs text-steel break-words">{s.subtitle} · {cadModelsFor(s.id).length} 3D</span></button>;})}
 </div></section></>}

 {tab==="cad"&&<TechnicalCadViewer key={system.id} systemId={system.id}/>}

 {tab==="diagram"?<section className="fek-stock-panel min-w-0"><div className="flex items-center justify-between flex-wrap gap-2"><h3 className="font-black text-xl">{system.title}</h3><span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700 dark:bg-white/10 dark:text-slate-200">Prinzipdarstellung</span></div><p className="mt-2 mb-4 text-sm text-steel">{system.description}</p>
 <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
 <TechnicalDiagram key={system.id} system={system} selected={current.id} onSelect={setComponent}/>
 <div className="min-w-0"><h4 className="font-black mb-2">Bauteile</h4><div className="grid gap-2">{system.components.map((p,i)=><button type="button" key={p.id} aria-pressed={p.id===current.id} onClick={()=>setComponent(p.id)} className={"flex items-center gap-2 rounded-lg border p-2 text-left "+(p.id===current.id?"border-red-500 bg-red-50 dark:bg-red-950/50":"border-slate-200 dark:border-white/10")}><span className={"grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-black text-white "+(p.id===current.id?"bg-red-600":"bg-slate-600")}>{i+1}</span><span className="text-sm font-bold break-words">{p.name}</span></button>)}</div><div className="mt-3 rounded-lg border border-slate-200 p-3 dark:border-white/10" aria-live="polite"><strong className="text-sm">{current.name}</strong><p className="mt-1 text-sm text-steel">{current.description}</p></div></div>
 </div><p className="mt-4 text-xs text-steel">Eigenes schematisches Lehrmodell, nicht maßstäblich. Keine Montagepositionen, Steuerzeiten, Anzugsdrehmomente oder Reparaturfreigabe. Für die tatsächliche Arbeit Originalunterlagen verwenden.</p>
 </section>:null}
 <div hidden={tab!=="data"}><Verification key={system.id+":"+id} system={system} vehicle={selected}/></div>
 </div>;
}
