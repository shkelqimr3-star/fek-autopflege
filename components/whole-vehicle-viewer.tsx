"use client";
import {useState} from "react";
import {Car,ExternalLink,Box,ShieldCheck,X} from "lucide-react";
import {wholeVehicleModels,wholeVehicleBrands,wholeVehicleFamilies,normalizeWholeBrand,localVehicleFamily,searchWholeVehicles,wholeVehicleEmbedUrl} from "@/lib/whole-vehicle-3d";

export function WholeVehicleViewer({vehicle}:{vehicle?:{brand:string;model:string;year?:number|string|null}}){
 const initialBrand=vehicle?normalizeWholeBrand(vehicle.brand):"";
 const initialFamily=vehicle?localVehicleFamily(initialBrand,vehicle.model):"";
 const [brand,setBrand]=useState(initialBrand),[model,setModel]=useState(initialFamily),[year,setYear]=useState(vehicle?.year?String(vehicle.year):""),[selectedId,setSelectedId]=useState(""),[approvedId,setApprovedId]=useState<string|null>(null);
 const [notice,setNotice]=useState("");
 const families=wholeVehicleFamilies(brand);
 const parsedYear=/^\d{4}$/.test(year)&&Number(year)>=1886&&Number(year)<=2100?Number(year):null;
 const invalidYear=!!year&&parsedYear===null;
 const models=invalidYear?[]:searchWholeVehicles(brand,model,parsedYear);
 const selected=models.find(m=>m.id===selectedId);
 const embed=selected?wholeVehicleEmbedUrl(selected.id,approvedId):null;
 function reset(){setSelectedId("");setApprovedId(null);setNotice("");}
 function fromRecord(){if(!vehicle)return;const b=normalizeWholeBrand(vehicle.brand),m=localVehicleFamily(b,vehicle.model);setBrand(b);setModel(m);setYear(vehicle.year?String(vehicle.year):"");reset();if(!b||!m)setNotice("Keine eindeutig zuordenbare Modellfamilie im 3D-Katalog. Bitte manuell auswählen.");}
 return <section className="fek-stock-panel min-w-0 overflow-hidden">
  <div className="flex items-start gap-3"><Car size={26} className="mt-1 shrink-0 text-red-600"/><div className="min-w-0"><h3 className="text-xl font-black tracking-tight">Fahrzeug in 3D</h3><p className="mt-1 text-sm text-steel">{wholeVehicleModels.length} Fahrzeugmodelle · {wholeVehicleBrands.length} Marken</p></div></div>
  {vehicle&&<button type="button" className="fek-action secondary mt-3 w-full" onClick={fromRecord}><Car size={17}/> Aus Fahrzeugakte übernehmen</button>}
  <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-3">
   <label className="fek-form-label min-w-0">Marke<select className="fek-edit-input w-full min-w-0" value={brand} onChange={e=>{setBrand(e.target.value);setModel("");reset();}}><option value="">Marke auswählen</option>{wholeVehicleBrands.map(b=><option key={b} value={b}>{b}</option>)}</select></label>
   <label className="fek-form-label min-w-0">Modell<select className="fek-edit-input w-full min-w-0" disabled={!brand} value={model} onChange={e=>{setModel(e.target.value);reset();}}><option value="">Modell auswählen</option>{families.map(f=><option key={f} value={f}>{f}</option>)}</select></label>
   <label className="fek-form-label min-w-0">Baujahr (optional)<input className="min-w-0" value={year} inputMode="numeric" maxLength={4} placeholder="z. B. 2008" onChange={e=>{setYear(e.target.value.replace(/\D/g,"").slice(0,4));reset();}} aria-invalid={invalidYear}/></label>
  </div>
  {notice&&<p className="mt-2 text-sm text-steel" role="status">{notice}</p>}
  {invalidYear&&<p className="mt-2 text-sm text-red-600" role="status">Bitte ein vierstelliges Baujahr eingeben.</p>}
  {brand&&model&&!invalidYear&&<div className="mt-4"><p className="text-sm font-bold text-steel" aria-live="polite">{models.length} Referenzmodell{models.length===1?"":"e"} gefunden</p>
  {models.length>0?<label className="fek-form-label mt-2 min-w-0">Generation / Modell auswählen<select className="fek-edit-input w-full min-w-0" value={selectedId} onChange={e=>{setSelectedId(e.target.value);setApprovedId(null);}}><option value="">Bitte auswählen</option>{models.map(m=><option key={m.id} value={m.id}>{m.brand} {m.model} · {m.generation}{m.from===null?" · Jahr offen":""}</option>)}</select></label>:<div className="mt-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-white/10">Kein Referenzmodell für diese Auswahl verfügbar. Baujahr entfernen, um andere Referenzmodelle dieser Modellfamilie zu sehen. Keine automatische Ersatzzuordnung.</div>}</div>}
  {selected&&<div className="mt-4 overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
   <div className="p-3"><h4 className="text-lg font-black break-words">{selected.brand} {selected.model} · {selected.generation}</h4><p className="mt-1 text-sm text-steel">{selected.detail}</p><p className="mt-1 text-xs text-steel">{selected.from===null?"Baujahr nicht belegt":selected.from===selected.to?"Referenzjahr: "+selected.from:"Referenzjahre laut Quelle: "+selected.from+"–"+selected.to}</p></div>
   {embed?<div className="bg-slate-900"><iframe key={embed} src={embed} title={selected.brand+" "+selected.model+" interaktives 3D-Referenzmodell"} className="block h-[350px] w-full border-0 sm:h-[500px]" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-pointer-lock" allow="fullscreen" allowFullScreen/><div className="bg-white p-2 dark:bg-slate-900"><button type="button" className="fek-action secondary w-full" onClick={()=>setApprovedId(null)}><X size={17}/> 3D-Ansicht schließen</button><p className="mt-2 text-xs text-steel">Falls der Viewer nicht lädt: Originalmodell öffnen.</p></div></div>:<div className="flex min-h-[210px] flex-col items-center justify-center gap-3 bg-slate-50 p-4 text-center dark:bg-white/5"><Box size={42} className="text-steel"/><p className="font-bold">Fahrzeug rundum betrachten</p><p className="max-w-md text-xs text-steel">Erst nach deinem Klick wird der externe Sketchfab-Viewer geladen. Keine FIN, Kennzeichen oder Kundendaten werden übermittelt.</p><button className="fek-action primary w-full sm:w-auto" type="button" onClick={()=>setApprovedId(selected.id)}>Fahrzeug 3D laden</button><a href="https://sketchfab.com/privacy" target="_blank" rel="noopener noreferrer" className="text-xs underline text-steel">Datenschutz des Anbieters</a></div>}
   <div className="grid gap-2 p-3"><p className="text-xs text-steel break-words">Urheber: <strong>{selected.author}</strong> · Sketchfab · {selected.license}</p><a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer" className="fek-action secondary w-full"><ExternalLink size={16}/> Originalmodell &amp; Lizenz</a></div>
  </div>}
  <div className="mt-4 flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-100"><ShieldCheck size={18} className="shrink-0"/><p>Referenzmodelle, keine FIN-genaue Fahrzeuggeometrie. Ausstattungsvarianten, Innenraum, Motor und Einzelteile sind nur sichtbar, soweit im Originalmodell vorhanden. Keine Teilefreigabe. Baujahrfilter ist keine Bestätigung der Übereinstimmung.</p></div>
 </section>;
}
