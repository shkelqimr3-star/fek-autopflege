"use client";
import {useEffect,useRef,useState} from "react";
import {Box,ExternalLink,Eye,EyeOff,RotateCcw,Upload} from "lucide-react";
type Part={id:number;label:string};
type Viewer={parts:Part[];select:(id:number)=>void;visibility:(ids:number[])=>void;reset:()=>void;dispose:()=>void};
const sources=[
 {name:"MMC Generic Small SUV Car",author:"MMC Works",license:"CC BY",url:"https://sketchfab.com/3d-models/mmc-generic-small-suv-car-5db696c6ed5d4bdc87905c1040fa072a",note:"Generisches SUV-Referenzmodell mit grober Mechanik. Hierarchie und Vollständigkeit noch nicht verifiziert; keine OEM-Zuordnung."},
 {name:"TABBY EVO · Open EV Platform",author:"Open Motors",license:"CC BY-SA 4.0",url:"https://www.openmotors.co/download/",note:"Offene technische Elektrofahrzeug-Plattform (CAD/STEP). Originaldownload war nicht abrufbar; vor dem Import ist eine GLB-Konvertierung nötig."},
];
export function AssemblyExplorer(){
 const host=useRef<HTMLDivElement>(null),viewer=useRef<Viewer|null>(null),generation=useRef(0);
 const [parts,setParts]=useState<Part[]>([]),[selected,setSelected]=useState(-1),[visible,setVisible]=useState<number[]>([]),[query,setQuery]=useState(""),[filename,setFilename]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>()=>{generation.current++;viewer.current?.dispose();viewer.current=null;},[]);
 async function load(file:File){
  const token=++generation.current;viewer.current?.dispose();viewer.current=null;setParts([]);setVisible([]);setSelected(-1);setQuery("");setError("");setFilename("");setBusy(true);
  try{
   if(!file.name.toLowerCase().endsWith(".glb")||file.size>60*1024*1024)throw Error("Bitte eine GLB-Datei bis 60 MB auswählen.");
   const url="/assembly-viewer/viewer.mjs";
   const [module,buffer]=await Promise.all([import(/* webpackIgnore: true */ url),file.arrayBuffer()]);
   if(token!==generation.current||!host.current)return;
   const v:Viewer=await module.createAssemblyViewer(host.current,buffer,(id:number)=>{if(token===generation.current)setSelected(id);});
   if(token!==generation.current){v.dispose();return;}
   viewer.current=v;setFilename(file.name);setParts(v.parts);setVisible(v.parts.map(p=>p.id));v.visibility(v.parts.map(p=>p.id));
  }catch(e){if(token===generation.current)setError(e instanceof Error?e.message:"Das Modell konnte nicht geöffnet werden.");}
  finally{if(token===generation.current)setBusy(false);}
 }
 function change(ids:number[]){setVisible(ids);viewer.current?.visibility(ids);}
 function pick(id:number){setSelected(id);viewer.current?.select(id);}
 const filtered=parts.filter(p=>p.label.toLowerCase().includes(query.toLowerCase()));
 return <section className="fek-stock-panel min-w-0 overflow-hidden">
  <div className="flex items-start gap-3"><Box size={27} className="shrink-0 text-red-600"/><div><h3 className="text-xl font-black tracking-tight">3D-Baugruppen Explorer</h3><p className="mt-1 text-sm text-steel">Originalgeometrie · Bauteile auswählen · sichtbar machen oder ausblenden</p></div></div>
  <div className="mt-4 rounded-xl border border-slate-200 p-3 dark:border-white/10">
   <label className="fek-form-label"><span className="flex items-center gap-2"><Upload size={18}/> Eigenes lizenziertes GLB laden</span><input type="file" accept=".glb,model/gltf-binary" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void load(f);e.target.value="";}} className="w-full min-w-0"/></label>
   <p className="mt-2 text-xs text-steel">Bis 60 MB, unkomprimiertes glTF 2.0 mit eingebetteten Daten. Nur auf diesem Gerät im Arbeitsspeicher, kein Upload, keine Speicherung.</p>
  </div>
  <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
   <div ref={host} className="relative h-[340px] w-full overflow-hidden bg-[#151d27] sm:h-[480px]" aria-label="Interaktive Originalgeometrie">
    {!parts.length&&<div className="pointer-events-none absolute inset-0 grid place-content-center gap-2 p-6 text-center text-slate-200"><Box size={42} className="mx-auto"/><strong>{busy?"Modell wird geprüft und geladen …":"Noch kein Baugruppenmodell geladen"}</strong><p className="text-xs text-slate-300">GLB mit getrennten Bauteilen auswählen.</p></div>}
   </div>
   {error&&<p role="alert" className="p-3 text-sm text-red-600 break-words">{error}</p>}
   {parts.length>0&&<div className="grid gap-3 p-3"><p className="break-all font-bold text-sm">{filename} · {parts.length} Geometrien · {visible.length} sichtbar</p>
    {parts.length===1&&<p className="text-sm text-amber-600">Die Datei enthält nur eine Geometrie. Einzelteile können nicht separat ausgewählt werden.</p>}
    <p className="text-xs text-steel">Mit einem Finger drehen, mit zwei Fingern zoomen oder verschieben. Teil antippen oder in der Liste auswählen.</p>
    <div className="grid grid-cols-2 gap-2">
     <button type="button" className="fek-action secondary !px-2 text-xs" onClick={()=>change(parts.map(p=>p.id))}><Eye size={16}/> Alle anzeigen</button>
     <button type="button" className="fek-action secondary !px-2 text-xs" onClick={()=>viewer.current?.reset()}><RotateCcw size={16}/> Ansicht zurück</button>
     <button type="button" className="fek-action secondary !px-2 text-xs" disabled={selected<0} onClick={()=>change(visible.filter(id=>id!==selected))}><EyeOff size={16}/> Teil ausblenden</button>
     <button type="button" className="fek-action primary !px-2 text-xs" disabled={selected<0} onClick={()=>change([selected])}>Teil isolieren</button>
    </div>
    <label className="fek-form-label">Geometrien suchen<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Originalname im Modell"/></label>
    <div className="max-h-72 overflow-y-auto grid gap-1">{filtered.slice(0,200).map(p=><button type="button" key={p.id} aria-pressed={p.id===selected} onClick={()=>pick(p.id)} className={"flex items-center justify-between gap-2 rounded-lg border p-2 text-left text-sm "+(p.id===selected?"border-red-500 bg-red-50 dark:bg-red-950":"border-slate-200 dark:border-white/10")}><span className="min-w-0 break-all">{p.label} · #{p.id+1}</span>{visible.includes(p.id)?<Eye size={16} className="shrink-0"/>:<EyeOff size={16} className="shrink-0"/>}</button>)}</div>
    {filtered.length>200&&<p className="text-xs text-steel">Erste 200 Treffer. Suche eingrenzen.</p>}
    <p className="text-xs text-steel">Die Teileliste stammt ausschließlich aus der tatsächlichen Modellgeometrie. Namen sind nicht automatisch OEM-Teilenummern.</p>
   </div>}
  </div>
  <div className="mt-4"><h4 className="font-black">Modellquellen</h4><p className="mt-1 text-sm text-steel">Noch keine lizenzierte, vollständige fahrzeugspezifische Baugruppe im Katalog verfügbar. Diese offenen Referenzen können als Ausgangspunkt dienen.</p><div className="mt-2 grid gap-2">{sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 dark:border-white/10"><div className="min-w-0"><strong className="block text-sm">{s.name}</strong><span className="text-xs text-steel">{s.author} · {s.license}</span><p className="mt-1 text-xs text-steel">{s.note}</p></div><ExternalLink size={17} className="shrink-0"/></a>)}</div></div>
  <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:bg-amber-950/60 dark:text-amber-100">Keine automatische Fahrzeug- oder FIN-Zuordnung. Nur ein nachweislich für Modell, Baujahr und Variante bestimmtes CAD-Modell darf als fahrzeugspezifisch bezeichnet werden. Keine Reparaturfreigabe.</p>
 </section>;
}
