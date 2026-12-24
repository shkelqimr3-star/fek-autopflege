"use client";
import {useEffect,useRef,useState,type ChangeEvent,type PointerEvent} from "react";
import {Camera,CheckCircle2,PenLine,Trash2} from "lucide-react";
import {ACCEPTANCE_STATEMENT,MAX_PHOTOS_PER_PHASE,MAX_PHOTO_BYTES,type PhotoPhase} from "@/lib/order-documentation";
type Metadata={
 status:string;
 acceptance:{notes:string;signerName:string|null;signedAt:string|null;updatedAt:string;statement:string|null}|null;
 photos:{id:string;phase:PhotoPhase;createdAt:string}[];
 permissions:{before:boolean;after:boolean;sign:boolean;viewSignature:boolean;viewAfter:boolean};
};
const when=(value:string)=>new Intl.DateTimeFormat("de-DE",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Berlin"}).format(new Date(value));
async function compressedPhoto(file:File){
 if(file.size>20_000_000)throw Error("Die Datei ist größer als 20 MB.");
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;await image.decode();
  if(!image.naturalWidth||!image.naturalHeight)throw Error("Bild konnte nicht geöffnet werden.");
  let max=1400;
  const canvas=document.createElement("canvas");
  for(let tries=0;tries<6;tries++){
   const scale=Math.min(1,max/Math.max(image.naturalWidth,image.naturalHeight));
   canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
   const ctx=canvas.getContext("2d");if(!ctx)throw Error("Bildverarbeitung nicht verfügbar.");
   ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
   const result=canvas.toDataURL("image/jpeg",.78);
   if(result.length<=Math.floor(MAX_PHOTO_BYTES*4/3))return result;
   max=Math.floor(max*.75);
  }
  throw Error("Bild konnte nicht ausreichend verkleinert werden.");
 }finally{URL.revokeObjectURL(url);}
}

function SignatureCapture({disabled,onChange,resetKey}:{disabled:boolean;onChange:(value:string)=>void;resetKey:number}){
 const ref=useRef<HTMLCanvasElement>(null),drawing=useRef<number|null>(null),last=useRef<{x:number;y:number}|null>(null);
 function clear(){
  const c=ref.current,ctx=c?.getContext("2d");
  if(c&&ctx){ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);}
  drawing.current=null;last.current=null;onChange("");
 }
 useEffect(()=>{clear();},[resetKey]);
 function position(e:PointerEvent<HTMLCanvasElement>){
  const c=e.currentTarget,rect=c.getBoundingClientRect();
  return {x:(e.clientX-rect.left)*c.width/rect.width,y:(e.clientY-rect.top)*c.height/rect.height};
 }
 function start(e:PointerEvent<HTMLCanvasElement>){
  if(disabled||drawing.current!==null)return;e.preventDefault();
  drawing.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);last.current=position(e);
 }
 function move(e:PointerEvent<HTMLCanvasElement>){
  if(drawing.current!==e.pointerId||!last.current)return;e.preventDefault();
  const next=position(e),ctx=e.currentTarget.getContext("2d");if(!ctx)return;
  ctx.strokeStyle="#14212f";ctx.lineWidth=4;ctx.lineCap="round";ctx.lineJoin="round";
  ctx.beginPath();ctx.moveTo(last.current.x,last.current.y);ctx.lineTo(next.x,next.y);ctx.stroke();last.current=next;
  onChange(e.currentTarget.toDataURL("image/png"));
 }
 function end(e:PointerEvent<HTMLCanvasElement>){
  if(drawing.current!==e.pointerId)return;drawing.current=null;last.current=null;
 }
 return <div className="grid gap-2">
  <canvas ref={ref} width={760} height={260} aria-label="Unterschrift mit Finger oder Stift zeichnen" className="w-full max-w-full rounded-lg border border-slate-300 bg-white touch-none" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}/>
  <button type="button" disabled={disabled} className="fek-action secondary w-fit" onClick={clear}>Unterschrift löschen</button>
 </div>;
}

export function OrderDocumentation({orderId,mode="full",orderStatus}:{orderId:string;mode?:"checkin"|"full";orderStatus?:string}){
 const [doc,setDoc]=useState<Metadata|null>(null),[notes,setNotes]=useState(""),[name,setName]=useState(""),[signature,setSignature]=useState(""),[confirmed,setConfirmed]=useState(false),[resetKey,setResetKey]=useState(0);
 const [draftVersion,setDraftVersion]=useState<string|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[loading,setLoading]=useState(true);
 const generation=useRef(0),inFlight=useRef(false);
 const endpoint="/api/orders/documentation?orderId="+encodeURIComponent(orderId);
 async function load(resetNotes=true){
  const current=++generation.current;
  try{
   const res=await fetch(endpoint,{cache:"no-store"}),value=await res.json();
   if(current!==generation.current)return false;
   if(!res.ok)throw Error(value.error||"Dokumentation konnte nicht geladen werden.");
   setDoc(value);if(resetNotes){setNotes(value.acceptance?.notes||"");setDraftVersion(value.acceptance?.updatedAt??null);}return true;
  }catch(e){if(current===generation.current)setError(e instanceof Error?e.message:"Dokumentation konnte nicht geladen werden.");return false;}
  finally{if(current===generation.current)setLoading(false);}
 }
 useEffect(()=>{setLoading(true);setError("");setNotice("");setDoc(null);setName("");setSignature("");setConfirmed(false);setResetKey(x=>x+1);void load();return()=>{generation.current++;};},[orderId,orderStatus]);
 async function mutate(values:Record<string,unknown>,success:string,resetNotes=true){
  if(inFlight.current)return false;inFlight.current=true;setBusy(true);setError("");setNotice("");
  try{
   const res=await fetch("/api/orders/documentation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderId,...values})});
   const result=await res.json().catch(()=>({}));if(!res.ok)throw Error(result.error||"Speichern fehlgeschlagen.");
   const updated=await load(resetNotes);
   setNotice(updated?success:"Gespeichert. Ansicht konnte nicht aktualisiert werden – bitte neu laden.");
   return true;
  }catch(e){setError(e instanceof Error?e.message:"Speichern fehlgeschlagen.");return false;}
  finally{inFlight.current=false;setBusy(false);}
 }
 async function upload(e:ChangeEvent<HTMLInputElement>,phase:PhotoPhase){
  const files=Array.from(e.target.files||[]);e.target.value="";
  if(!files.length||!doc||inFlight.current)return;
  const available=MAX_PHOTOS_PER_PHASE-doc.photos.filter(p=>p.phase===phase).length;
  if(files.length>available){setError("Maximal fünf Fotos pro Phase. Bitte weniger Bilder auswählen.");return;}
  inFlight.current=true;setBusy(true);setError("");setNotice("");
  let saved=0;
  try{
   for(const file of files){
    const image=await compressedPhoto(file),photoId="photo-"+crypto.randomUUID();
    const res=await fetch("/api/orders/documentation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderId,action:"photo",phase,photoId,image})});
    const result=await res.json().catch(()=>({}));if(!res.ok)throw Error(result.error||"Foto konnte nicht gespeichert werden.");saved++;
   }
   setNotice(saved+" Foto(s) gespeichert.");
  }catch(e){setError((saved?saved+" Foto(s) gespeichert. ":"")+(e instanceof Error?e.message:"Upload fehlgeschlagen."));}
  finally{await load(false);inFlight.current=false;setBusy(false);}
 }
 const canSign=doc?.permissions.sign&&!doc.acceptance?.signedAt;
 const saveNote=()=>mutate({action:"note",notes,version:draftVersion},"Annahmenotiz gespeichert.");
 const sign=async()=>{
  if(!doc||!name.trim()||!signature||!confirmed){setError("Name, Unterschrift und Bestätigung fehlen.");return;}
  if(await mutate({action:"sign",notes,signerName:name,signature,confirmed,version:draftVersion,photoIds:doc.photos.filter(p=>p.phase==="BEFORE").map(p=>p.id)},"Annahme mit Unterschrift gespeichert.")){setSignature("");setName("");setConfirmed(false);setResetKey(x=>x+1);}
 };
 if(loading)return <section className="fek-stock-panel text-sm text-steel">Dokumentation wird geladen…</section>;
 if(!doc)return <section className="fek-stock-panel grid gap-2"><h2 className="font-black">Fahrzeugdokumentation</h2><p role="alert" className="text-sm text-red-600">{error||"Dokumentation nicht verfügbar."}</p><button className="fek-action secondary" onClick={()=>{setLoading(true);setError("");void load();}}>Erneut versuchen</button></section>;
 function photoSection(phase:PhotoPhase){
  const photos=doc!.photos.filter(p=>p.phase===phase),editable=phase==="BEFORE"?doc!.permissions.before:doc!.permissions.after;
  return <section className="rounded-lg border border-slate-200 dark:border-white/10 p-3 grid gap-3 min-w-0">
   <div className="flex items-center justify-between gap-2"><h3 className="font-black flex gap-2 items-center"><Camera size={19} className="text-signal shrink-0"/>{phase==="BEFORE"?"Vorher / Annahme":"Nachher"}</h3><span className="text-xs text-steel">{photos.length}/{MAX_PHOTOS_PER_PHASE}</span></div>
   {photos.length>0?<div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{photos.map(p=><div key={p.id} className="min-w-0 grid gap-1">
    <a href={endpoint+"&photoId="+encodeURIComponent(p.id)} target="_blank" rel="noreferrer" aria-label="Foto vergrößern"><img src={endpoint+"&photoId="+encodeURIComponent(p.id)} alt={phase==="BEFORE"?"Annahmefoto":"Nachher-Foto"} className="w-full aspect-[4/3] rounded-md object-cover bg-slate-100" loading="lazy"/></a>
    <p className="text-[11px] text-steel break-words">{when(p.createdAt)}</p>
    {editable&&<button type="button" className="fek-action secondary text-xs" disabled={busy} onClick={()=>{if(window.confirm("Dieses Foto aus der Dokumentation entfernen?"))void mutate({action:"removePhoto",photoId:p.id},"Foto entfernt.",false);}}><Trash2 size={14}/> Entfernen</button>}
   </div>)}</div>:<p className="text-sm text-steel">Noch keine Fotos gespeichert.</p>}
   {editable&&photos.length<MAX_PHOTOS_PER_PHASE&&<label className="fek-action primary cursor-pointer w-full" aria-disabled={busy}><Camera size={18}/>{busy?"Bitte warten…":"Foto aufnehmen / auswählen"}<input type="file" accept="image/*" multiple disabled={busy} className="sr-only" onChange={e=>void upload(e,phase)}/></label>}
  </section>;
 }
 return <section className="fek-stock-panel grid gap-4 min-w-0">
  <h2 className="text-xl font-black">Fahrzeugdokumentation</h2>
  {notice&&<p role="status" className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{notice}</p>}
  {error&&<div role="alert" className="text-sm text-red-600 grid gap-2">{error}<button className="fek-action secondary w-fit" disabled={busy} onClick={()=>{setError("");void load();}}>Neu laden</button></div>}
  {photoSection("BEFORE")}
  <div className="grid gap-3 min-w-0">
   <h3 className="font-black flex gap-2 items-center"><PenLine size={18} className="text-signal"/> Annahmenotiz & Kundenbestätigung</h3>
   <label className="fek-form-label">Zustand / vorhandene Schäden / Hinweise<textarea className="fek-edit-input min-h-[100px]" value={notes} onChange={e=>{setNotes(e.target.value);setConfirmed(false);}} maxLength={4000} disabled={busy||!doc.permissions.before} placeholder="Z. B. Kratzer vorne rechts, Schlüssel übergeben…"/></label>
   {doc.permissions.before&&<button disabled={busy} className="fek-action secondary" onClick={()=>void saveNote()}>Notiz speichern</button>}
   {doc.acceptance?.signedAt?<div className="rounded-lg bg-emerald-50 dark:bg-emerald-950 p-3 grid gap-2"><p className="font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2"><CheckCircle2 size={19}/> Annahme unterschrieben</p><p className="text-sm">{doc.acceptance.signerName||"Kundenbestätigung"} · {when(doc.acceptance.signedAt)}</p><p className="text-xs">{doc.acceptance.statement||ACCEPTANCE_STATEMENT}</p>{doc.permissions.viewSignature&&<img src={endpoint+"&signature=1"} alt="Gespeicherte Kundenunterschrift" className="max-w-full w-full rounded-md bg-white object-contain"/>}<p className="text-xs text-steel">Annahmenotiz und Vorher-Fotos sind nach der Unterschrift gesperrt.</p></div>:canSign?<div className="rounded-lg border border-slate-200 dark:border-white/10 p-3 grid gap-3">
    <label className="fek-form-label">Name der unterschreibenden Person<input value={name} onChange={e=>{setName(e.target.value);setConfirmed(false);}} disabled={busy} maxLength={160} placeholder="Vor- und Nachname"/></label>
    <p className="text-sm">{ACCEPTANCE_STATEMENT}</p>
    <SignatureCapture disabled={busy} onChange={value=>{setSignature(value);setConfirmed(false);}} resetKey={resetKey}/>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>Die unterschreibende Person hat die Annahmedokumentation gelesen und bestätigt.</label>
    <button className="fek-action primary" disabled={busy||!confirmed||!name.trim()||!signature} onClick={()=>void sign()}>Unterschrift speichern</button>
   </div>:<p className="text-sm text-steel">Keine Kundenbestätigung gespeichert.</p>}
  </div>
  {mode==="full"&&doc.permissions.viewAfter&&photoSection("AFTER")}
  {mode==="full"&&doc.permissions.viewAfter&&!doc.permissions.after&&doc.status!=="FERTIG"&&<p className="text-xs text-steel">Nachher-Fotos können während der Arbeiten oder bei Status „Fertig“ hinzugefügt werden, sofern der Auftrag nicht abgerechnet oder abgeholt ist.</p>}
 </section>;
}
