"use client";
import { useEffect, useRef, useState } from "react";
import { Bell, CalendarDays, ArrowRight, X } from "lucide-react";
import { newlyPending, pendingRequestIds } from "@/lib/booking-live";
import type { BookingRequest } from "@/lib/workshop-types";
type Counts = {appointments:number;quotes:number;overdue:number;upcoming:number};
type Snapshot = Counts & {requests:BookingRequest[]};
type Props={onSessionEnd:()=>void;requests:BookingRequest[];onSnapshot:(requests:BookingRequest[],startedAt:number)=>boolean;onRequests:()=>void;onReminders:()=>void};
export function WorkshopAdminAlerts({onSessionEnd,requests,onSnapshot,onRequests,onReminders}:Props) {
  const [snapshot,setSnapshot]=useState<Counts|null>(null);
  const [stale,setStale]=useState(false);
  const [unread,setUnread]=useState<string[]>([]);
  const [initialIds] = useState(() => pendingRequestIds(requests));
  const last = useRef(initialIds);
  const endSession = useRef(onSessionEnd);
  endSession.current = onSessionEnd;
  const applySnapshot=useRef(onSnapshot);
  applySnapshot.current=onSnapshot;
  useEffect(()=>{
    const controller=new AbortController();let busy=false;
    const poll=async()=>{
      if(document.hidden||busy||controller.signal.aborted)return;
      busy=true;
      const startedAt=Date.now();
      try{
        const r=await fetch("/api/booking/notifications",{cache:"no-store",credentials:"same-origin",signal:controller.signal});
        if (controller.signal.aborted) return;
        if (r.status === 401 || r.status === 403) {
          endSession.current();
          return;
        }
        if(!r.ok)throw Error();
        const next:Snapshot=await r.json();
        if(controller.signal.aborted)return;
        if(!Array.isArray(next.requests))throw Error();
        if(!applySnapshot.current(next.requests,startedAt))return;
        const ids=pendingRequestIds(next.requests);
        const added=newlyPending(last.current,ids);
        last.current=ids;
        setUnread(current => {
          if (!added.length && current.every(id => ids.has(id))) return current;
          return Array.from(new Set([...current.filter(id => ids.has(id)), ...added]));
        });
        const {appointments, quotes, overdue, upcoming} = next;
        setSnapshot(prev => prev && prev.appointments === appointments && prev.quotes === quotes &&
          prev.overdue === overdue && prev.upcoming === upcoming ? prev : {appointments, quotes, overdue, upcoming});
        setStale(false);
      }catch{if(!controller.signal.aborted)setStale(true);}
      finally{busy=false;}
    };
    void poll();
    const timer=window.setInterval(poll,15000);
    window.addEventListener("focus",poll);window.addEventListener("pageshow",poll);document.addEventListener("visibilitychange",poll);
    return()=>{controller.abort();window.clearInterval(timer);window.removeEventListener("focus",poll);window.removeEventListener("pageshow",poll);document.removeEventListener("visibilitychange",poll);};
  },[]);
  const pending=snapshot?snapshot.appointments+snapshot.quotes:pendingRequestIds(requests).size;
  const due=snapshot?snapshot.overdue+snapshot.upcoming:null;
  const openRequests=()=>{setUnread([]);onRequests();};
  return <>
    <section aria-label="Live-Hinweise" className="mb-4 grid gap-2 sm:grid-cols-2" aria-live="polite">
      <button type="button" className="premium-card flex items-center gap-3 rounded-md p-3 text-left" onClick={openRequests}>
        <Bell className={unread.length?"h-6 w-6 shrink-0 text-red-600":"h-6 w-6 shrink-0 text-signal"}/><span className="min-w-0 flex-1"><strong className="block">{unread.length?"Neue Anfrage eingegangen":pending+" offene Anfragen"}</strong><span className="text-xs text-steel">{snapshot?snapshot.appointments+" Termine · "+snapshot.quotes+" Angebote":"Live-Abgleich wird geladen …"}</span></span><ArrowRight className="h-4 w-4 shrink-0"/>
      </button>
      <button type="button" className="premium-card flex items-center gap-3 rounded-md p-3 text-left" onClick={onReminders}>
        <CalendarDays className="h-6 w-6 shrink-0 text-signal"/><span className="min-w-0 flex-1"><strong className="block">{due===null?"Service-Erinnerungen":due+" fällige Services / Fristen"}</strong><span className="text-xs text-steel">{snapshot?snapshot.overdue+" überfällig · "+snapshot.upcoming+" bald fällig":"Live-Abgleich wird geladen …"}</span></span><ArrowRight className="h-4 w-4 shrink-0"/>
      </button>
      <span className="text-xs text-steel sm:col-span-2">{stale?"Live-Abgleich derzeit nicht verfügbar · letzter Stand":snapshot?"Live · Abgleich alle 15 Sekunden bei geöffnetem Admin":"Live-Abgleich startet …"}</span>
    </section>
    {unread.length>0&&<aside role="status" className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-sm items-start gap-3 rounded-xl border border-red-500 bg-white p-3 shadow-xl dark:bg-slate-950 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-96">
      <Bell className="mt-1 h-5 w-5 shrink-0 text-red-600"/>
      <div className="min-w-0 flex-1"><strong className="block">{unread.length===1?"Neue Anfrage eingegangen":unread.length+" neue Anfragen eingegangen"}</strong><button className="mt-1 text-sm font-bold text-red-600 underline" type="button" onClick={openRequests}>Anfragen anzeigen</button></div>
      <button type="button" className="p-2" aria-label="Hinweis schließen" onClick={()=>setUnread([])}><X className="h-5 w-5"/></button>
    </aside>}
  </>;
}
