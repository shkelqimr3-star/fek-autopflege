"use client";
import { useState } from "react";
import { Camera, ChevronDown, ChevronUp, Trash2 } from "lucide-react";
type Album={id:string;customerName:string;vehicleBrand:string;vehicleModel:string;serviceType:string;status:string;createdAt:string};
const endpoint="/api/booking/photos";
const button="touch-button inline-flex items-center justify-center gap-2 rounded-md border border-slate-200 px-3 py-3 text-sm font-bold dark:border-white/15";
export function BookingPhotoArchive(){
  const [open,setOpen]=useState(false),[items,setItems]=useState<Album[]>([]),[page,setPage]=useState(0),[more,setMore]=useState(false);
  const [album,setAlbum]=useState<{id:string;count:number}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function load(nextPage:number){
    setBusy(true);setError("");setAlbum(null);
    try{const r=await fetch(endpoint+"?page="+nextPage,{cache:"no-store"});if(!r.ok)throw Error();const j=await r.json();if (!Array.isArray(j?.requests)) throw Error();setItems(j.requests);setMore(j.hasMore);setPage(nextPage);}
    catch{setError("Kundenfotos konnten nicht geladen werden.");setItems([]);}finally{setBusy(false);}
  }
  async function select(id:string){
    if(album?.id===id){setAlbum(null);return;}
    setBusy(true);setError("");setAlbum(null);
    try{const r=await fetch(endpoint+"?id="+encodeURIComponent(id),{cache:"no-store"});if(!r.ok)throw Error();const j=await r.json();if (!Number.isSafeInteger(j?.count) || j.count < 0) throw Error();setAlbum({id,count:j.count});}
    catch{setError("Fotos konnten nicht geladen werden.");}finally{setBusy(false);}
  }
  async function remove(id:string){
    if(!window.confirm("Alle Kundenfotos dieser Anfrage unwiderruflich löschen? Die Anfrage bleibt erhalten."))return;
    setBusy(true);setError("");
    try{const r=await fetch(endpoint,{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});if(!r.ok)throw Error();await load(page);}
    catch{setError("Fotos konnten nicht gelöscht werden.");setBusy(false);}
  }
  return <section className="mt-4 rounded-lg border border-slate-200 p-3 dark:border-white/10">
    <button className="flex min-h-[44px] w-full items-center gap-2 text-left font-black" type="button" aria-expanded={open} disabled={busy} onClick={()=>{setOpen(!open);if(!open)void load(0);}}><Camera size={19}/> Kundenfotos & Archiv <span className="ml-auto">{open?<ChevronUp size={18}/>:<ChevronDown size={18}/>}</span></button>
    {open&&<div className="mt-3 space-y-3">
      <p className="text-sm text-steel">Freiwillig vom Kunden eingesandte Fotos – auch nach Terminbestätigung. Keine Annahmedokumentation.</p>
      {busy&&<p role="status" className="text-sm text-steel">Wird geladen…</p>}{error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
      {!busy&&!error&&!items.length&&<p className="text-sm text-steel">Keine Kundenfotos vorhanden.</p>}
      {items.map(item=><div key={item.id} className="rounded-md border border-slate-200 p-3 dark:border-white/15">
        <p className="break-words font-bold">{item.customerName} · {item.vehicleBrand} {item.vehicleModel}</p><p className="break-words text-sm text-steel">{item.serviceType} · {new Date(item.createdAt).toLocaleDateString("de-DE",{timeZone:"Europe/Berlin"})}</p>
        <div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={busy} className={button} onClick={()=>select(item.id)}>{album?.id===item.id?"Fotos schließen":"Fotos ansehen"}</button><button type="button" disabled={busy} className={button+" text-red-600"} onClick={()=>remove(item.id)}><Trash2 size={16}/> Fotos löschen</button></div>
        {album?.id===item.id&&<div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">{album.count===0?<p className="text-sm text-steel">Keine gültigen Fotos vorhanden.</p>:Array.from({length:album.count},(_,i)=><a key={i} href={endpoint+"?id="+encodeURIComponent(item.id)+"&index="+i} target="_blank" rel="noopener noreferrer"><img loading="lazy" decoding="async" className="aspect-square w-full rounded-md border border-slate-200 object-contain dark:border-white/10" src={endpoint+"?id="+encodeURIComponent(item.id)+"&index="+i} alt={`Kundenfoto ${i+1}`}/></a>)}</div>}
      </div>)}
      <div className="flex gap-2">{page>0&&<button type="button" className={button} disabled={busy} onClick={()=>load(page-1)}>Zurück</button>}{more&&<button type="button" className={button} disabled={busy} onClick={()=>load(page+1)}>Weitere Anfragen</button>}<button type="button" className={button} disabled={busy} onClick={()=>load(page)}>Aktualisieren</button></div>
    </div>}
  </section>;
}
