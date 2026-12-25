"use client";
import { useEffect, useState } from "react";
import styles from "@/app/booking/service-picker.module.css";

export function AvailableTimes({date,value,onChange}:{date:string;value:string;onChange:(time:string)=>void}) {
  const [result,setResult]=useState<{date:string;slots:string[]|null}|null>(null);
  useEffect(()=>{
    if(!date)return;
    const controller=new AbortController();
    fetch("/api/booking/availability?date="+encodeURIComponent(date),{signal:controller.signal,cache:"no-store"})
      .then(async r=>{if(!r.ok)throw Error();const data=await r.json();if(!Array.isArray(data.slots))throw Error();return data.slots as string[];})
      .then(slots=>{if(!controller.signal.aborted)setResult({date,slots});})
      .catch(()=>{if(!controller.signal.aborted)setResult({date,slots:null});});
    return ()=>{controller.abort();setResult(null);};
  },[date]);
  if(!date)return null;
  const slots=result?.date===date?result.slots:undefined;
  return <section className={styles.availableTimes} aria-label="Terminvorschläge">
    <strong>Terminvorschläge</strong>
    <p>Unverbindliche Wunschzeiten (je 1 Stunde). Wir bestätigen Ihren Termin persönlich. Andere Zeiten können Sie unten angeben.</p>
    {slots===undefined?<p role="status">Zeiten werden geprüft …</p>:slots===null?<p role="status">Vorschläge gerade nicht verfügbar. Bitte Wunschzeit eingeben.</p>:slots.length===0?<p role="status">Keine Vorschlagszeit frei. Andere Wunschzeit anfragen oder Datum ändern.</p>:<div className={styles.timeGrid}>{slots.map(time=><button type="button" key={time} aria-pressed={value===time} onClick={()=>onChange(time)}>{time}</button>)}</div>}
  </section>;
}
