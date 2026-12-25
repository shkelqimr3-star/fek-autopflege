"use client";
import { useEffect, useRef, useState } from "react";
import { Bell, CalendarDays, ArrowRight } from "lucide-react";
type Snapshot={appointments:number;quotes:number;latestId:string|null;latestAt:string|null;overdue:number;upcoming:number};
export function WorkshopAdminAlerts({onRequests,onReminders}:{onRequests:()=>void;onReminders:()=>void}) {
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [stale,setStale]=useState(false);
  const [newRequest,setNewRequest]=useState(false);
  const last=useRef<Snapshot|null>(null);
  useEffect(()=>{
    const controller=new AbortController();let busy=false;
    const poll=async()=>{
      if(document.hidden||busy||controller.signal.aborted)return;
      busy=true;
      try{
        const r=await fetch("/api/booking/notifications",{cache:"no-store",signal:controller.signal});
        if(!r.ok)throw Error();
        const next:Snapshot=await r.json();
        if(controller.signal.aborted)return;
        if(last.current && (next.appointments+next.quotes>last.current.appointments+last.current.quotes || (next.latestAt && next.latestAt>(last.current.latestAt??""))))setNewRequest(true);
        if(next.appointments+next.quotes===0)setNewRequest(false);
        last.current=next;setSnapshot(next);setStale(false);
      }catch{if(!controller.signal.aborted)setStale(true);}
      finally{busy=false;}
    };
    void poll();
    const timer=window.setInterval(poll,45000);
    window.addEventListener("focus",poll);document.addEventListener("visibilitychange",poll);
    return()=>{controller.abort();window.clearInterval(timer);window.removeEventListener("focus",poll);document.removeEventListener("visibilitychange",poll);};
  },[]);
  if(!snapshot)return stale?<p className="mb-3 text-xs text-steel">Live-Hinweise derzeit nicht verfügbar.</p>:null;
  const pending=snapshot.appointments+snapshot.quotes, due=snapshot.overdue+snapshot.upcoming;
  return <section aria-label="Live-Hinweise" className="mb-4 grid gap-2 sm:grid-cols-2" aria-live="polite">
    <button type="button" className="premium-card flex items-center gap-3 rounded-md p-3 text-left" onClick={()=>{setNewRequest(false);onRequests();}}>
      <Bell className={newRequest?"h-6 w-6 shrink-0 text-red-600":"h-6 w-6 shrink-0 text-signal"}/><span className="min-w-0 flex-1"><strong className="block">{newRequest?"Neue Anfrage eingegangen":pending+" offene Anfragen"}</strong><span className="text-xs text-steel">{snapshot.appointments} Termine · {snapshot.quotes} Angebote</span></span><ArrowRight className="h-4 w-4 shrink-0"/>
    </button>
    <button type="button" className="premium-card flex items-center gap-3 rounded-md p-3 text-left" onClick={onReminders}>
      <CalendarDays className="h-6 w-6 shrink-0 text-signal"/><span className="min-w-0 flex-1"><strong className="block">{due} fällige Services / Fristen</strong><span className="text-xs text-steel">{snapshot.overdue} überfällig · {snapshot.upcoming} nächste 30 Tage</span></span><ArrowRight className="h-4 w-4 shrink-0"/>
    </button>{stale&&<span className="text-xs text-steel sm:col-span-2">Letzter Stand · Live-Aktualisierung derzeit nicht verfügbar.</span>}
  </section>;
}
