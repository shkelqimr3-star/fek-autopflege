"use client";
import { useEffect, useState } from "react";
import styles from "@/app/booking/service-picker.module.css";

type Availability = {date:string; state:"open"|"closed"|"unconfirmed"|"failed"; slots:string[]};

export function AvailableTimes({date,value,onChange,onClosed}:{date:string;value:string;onChange:(time:string)=>void;onClosed:(date:string)=>void}) {
  const [result,setResult] = useState<Availability | null>(null);
  useEffect(() => {
    if (!date) return;
    let active: AbortController | undefined;
    let timer: number | undefined;
    async function refresh() {
      window.clearTimeout(timer);
      active?.abort();
      active = undefined;
      if (document.hidden) {
        setResult(null);
        return;
      }
      const controller = new AbortController();
      active = controller;
      const timeout = window.setTimeout(() => controller.abort(), 10000);
      try {
        const r = await fetch("/api/booking/availability?date=" + encodeURIComponent(date), {signal:controller.signal,cache:"no-store"});
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!["open","closed","unconfirmed"].includes(data?.state) || !Array.isArray(data.slots) ||
            !data.slots.every((s:unknown) => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s))) throw Error();
        if (active === controller) {
          setResult({date,state:data.state,slots:data.state === "open" ? data.slots : []});
          onClosed(data.state === "closed" ? date : "");
        }
      } catch {
        if (active === controller) setResult({date,state:"failed",slots:[]});
      } finally {
        window.clearTimeout(timeout);
        if (active === controller && !document.hidden) timer = window.setTimeout(refresh, 60000);
      }
    }
    void refresh();
    document.addEventListener("visibilitychange",refresh);
    return () => {
      document.removeEventListener("visibilitychange",refresh);
      window.clearTimeout(timer);
      active?.abort();
      active = undefined;
    };
  },[date,onClosed]);
  if (!date) return null;
  const data = result?.date === date ? result : null;
  const message = !data ? "Zeiten werden geprüft …"
    : data.state === "unconfirmed" ? "Die Öffnungszeiten sind noch nicht bestätigt. Bitte geben Sie Ihre Wunschzeit ein."
    : data.state === "closed" ? "An diesem Tag ist die Werkstatt geschlossen. Bitte wählen Sie ein anderes Datum."
    : data.state === "failed" ? "Vorschläge gerade nicht verfügbar. Bitte Wunschzeit eingeben."
    : !data.slots.length ? "Keine Vorschlagszeit frei. Andere Wunschzeit anfragen oder Datum ändern."
    : "";
  return <section className={styles.availableTimes} aria-label="Terminvorschläge">
    <strong>Terminvorschläge</strong>
    <p>Wir bestätigen Ihren Termin persönlich. Ihre Anfrage ist unverbindlich.</p>
    {message ? <p role="status">{message}</p> : <>
      <p>Freie Zeiten für jeweils 60 Minuten. Andere Wunschzeiten können Sie unten anfragen.</p>
      <div className={styles.timeGrid}>{data?.slots.map(time=><button type="button" key={time} aria-pressed={value===time} onClick={()=>onChange(time)}>{time}</button>)}</div>
    </>}
  </section>;
}
