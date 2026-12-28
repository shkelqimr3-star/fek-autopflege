"use client";
import {useState} from "react";
import {Box,ExternalLink,Image,ShieldCheck,X,Search} from "lucide-react";
import {cadCategories,cadModels,cadModelsFor,cadEmbedUrl,photoReferencesFor,searchCadModels} from "@/lib/technical-cad-models";

export function TechnicalCadViewer({systemId}:{systemId:string}){
 const [category,setCategory]=useState(systemId);
 const [query,setQuery]=useState("");
 const [kind,setKind]=useState("all");
 const models=searchCadModels(category,query,kind),photos=category==="all"?[]:photoReferencesFor(category);
 const [selectedId,setSelectedId]=useState("");
 const [approvedId,setApprovedId]=useState<string|null>(null);
 const model=models.find(m=>m.id===selectedId)??models[0];
 const embed=model?cadEmbedUrl(model.id,approvedId):null;
 function resetViewer(){setSelectedId("");setApprovedId(null);}
 return <section className="fek-stock-panel min-w-0 overflow-hidden">
  <div className="flex items-start gap-3"><Box size={25} className="mt-1 shrink-0 text-red-600"/><div className="min-w-0"><h3 className="text-xl font-black tracking-tight">3D-Modellbibliothek</h3><p className="mt-1 text-sm text-steel">{cadModels.length} kuratierte Modelle · {cadCategories.length} Kategorien · CC BY</p></div></div>
  <div className="mt-4 grid min-w-0 gap-3">
   <label className="fek-form-label"><span className="flex items-center gap-2"><Search size={16}/> Bauteil suchen</span><input value={query} maxLength={100} onChange={e=>{setQuery(e.target.value);if(!query&&e.target.value)setCategory("all");resetViewer();}} placeholder="z. B. Turbolader, Radlager, Kolben" autoComplete="off"/></label>
   <div className="grid min-w-0 gap-2 sm:grid-cols-2">
    <label className="fek-form-label min-w-0">Kategorie<select className="fek-edit-input w-full min-w-0" value={category} onChange={e=>{setCategory(e.target.value);resetViewer();}}><option value="all">Alle Kategorien ({cadModels.length})</option>{cadCategories.map(c=><option key={c.id} value={c.id}>{c.name} ({cadModelsFor(c.id).length})</option>)}</select></label>
    <label className="fek-form-label min-w-0">Modelltyp<select className="fek-edit-input w-full min-w-0" value={kind} onChange={e=>{setKind(e.target.value);resetViewer();}}><option value="all">Alle Modelltypen</option><option>CAD</option><option>3D-Scan</option><option>3D-Modell</option></select></label>
   </div>
   <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold text-steel" aria-live="polite">{models.length} Modell{models.length===1?"":"e"} gefunden</p><button type="button" className="text-sm font-bold underline" onClick={()=>{setCategory("all");setQuery("");setKind("all");resetViewer();}}>Alle Modelle</button></div>
   {models.length>0?<label className="fek-form-label min-w-0">Modell auswählen<select className="fek-edit-input w-full min-w-0" value={model?.id??""} onChange={e=>{setSelectedId(e.target.value);setApprovedId(null);}}>{models.map(m=><option key={m.id} value={m.id}>{m.name} · {m.kind}</option>)}</select></label>:<div className="rounded-lg border border-slate-200 p-4 text-sm dark:border-white/10">Keine passenden Modelle gefunden. Suchbegriff, Kategorie oder Modelltyp ändern.</div>}
  </div>
  {category==="belt"&&<p className="mt-3 rounded-lg border border-slate-200 p-3 text-sm dark:border-white/10">Für den kompletten Zahnriementrieb steht hier noch kein verifiziertes frei lizenziertes 3D-Modell bereit. Nutze das Nockenwellenmodell und die Originalfotos unten.</p>}
  {model&&<div className="mt-4 overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
   <div className="p-3"><h4 className="font-black text-lg break-words">{model.name}</h4><p className="mt-1 text-sm text-steel">{model.description}</p></div>
   {embed?<div className="min-w-0 bg-slate-900"><iframe key={embed} src={embed} title={model.name+" – interaktives 3D-Modell"} className="block h-[360px] w-full border-0 sm:h-[480px]" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-pointer-lock" allow="fullscreen" allowFullScreen/><div className="bg-white p-2 dark:bg-slate-900"><button type="button" className="fek-action secondary w-full" onClick={()=>setApprovedId(null)}><X size={17}/> 3D-Ansicht schließen</button><p className="mt-2 text-xs text-steel">Falls der Viewer nicht lädt: Originalmodell über den Link unten öffnen.</p></div></div>:
   <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 bg-slate-50 p-5 text-center dark:bg-white/5"><Box size={42} className="text-steel"/><p className="text-sm font-bold">Interaktive 3D-Ansicht</p><p className="max-w-md text-xs text-steel">Erst nach deinem Klick wird der externe Sketchfab-Viewer geladen. Dabei wird eine Verbindung zum Anbieter aufgebaut. Keine FIN, Kunden- oder Fahrzeugdaten werden von F.E.K übertragen.</p><button type="button" className="fek-action primary w-full sm:w-auto" onClick={()=>setApprovedId(model.id)}>3D-Modell laden</button><a href="https://sketchfab.com/privacy" target="_blank" rel="noopener noreferrer" className="text-xs underline text-steel">Datenschutz des Anbieters</a></div>}
   <div className="grid gap-2 p-3"><p className="text-xs text-steel break-words">Urheber: <strong>{model.author}</strong> · Quelle: Sketchfab · Lizenz: {model.license} (unverändert)</p><a href={model.sourceUrl} target="_blank" rel="noopener noreferrer" className="fek-action secondary w-full"><ExternalLink size={16}/> Originalmodell &amp; Lizenz</a></div>
  </div>}
  {photos.length>0&&<div className="mt-4"><h4 className="flex items-center gap-2 font-black"><Image size={18}/> Originalfotos</h4><div className="mt-2 grid gap-2">{photos.map(p=><a key={p.sourceUrl} href={p.sourceUrl} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-white/10"><div className="min-w-0"><strong className="block break-words text-sm">{p.name}</strong><span className="text-xs text-steel break-words">{p.author} · Wikimedia Commons · {p.license}</span></div><ExternalLink size={18} className="shrink-0"/></a>)}</div></div>}
  <div className="mt-4 flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-100"><ShieldCheck size={18} className="shrink-0"/><p>Allgemeine Anschauungsmodelle, nicht als fahrzeugspezifische Reparaturzeichnung, Maßangabe oder Teilefreigabe verwenden. Externe Inhalte können sich ändern; verbindliche Daten nur aus Originalunterlagen.</p></div>
 </section>;
}
