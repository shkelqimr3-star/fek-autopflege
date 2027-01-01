"use client";
import { useRef, useState, type FormEvent } from "react";
import { dayNames, emptyHours, readHours, validateHours, type Period, type Workday, type WorkshopHours } from "@/lib/workshop-hours";

function Times({value, label, change}: {value:Period; label:string; change:(value:Period)=>void}) {
  return <div className="grid min-w-0 grid-cols-2 gap-2">
    {(["from","to"] as const).map(key => {
      const title = key === "from" ? "Von" : "Bis";
      return <label key={key} className="min-w-0 text-xs font-bold">{title}
        <input aria-label={label + " " + title} className="fek-edit-input mt-1 block" type="time" required
          value={value[key]} onChange={e => change({...value, [key]:e.target.value})} />
      </label>;
    })}
  </div>;
}

export function WorkshopHoursEditor({raw, onSaved}: {raw:string; onSaved:(raw:string)=>void}) {
  const [base,setBase] = useState(raw);
  const [plan,setPlan] = useState<WorkshopHours>(() => readHours(raw) ?? emptyHours());
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const saving = useRef(false);
  const current = readHours(base);
  const dirty = JSON.stringify(plan) !== JSON.stringify(current ?? emptyHours());
  function edit(changes: Partial<WorkshopHours>) {
    setError(""); setNotice("");
    setPlan({...plan, confirmed:false, ...changes});
  }
  function changeDay(index:number, day:Workday | null) {
    edit({days:plan.days.map((row,i) => i===index ? day : row)});
  }
  async function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving.current) return;
    setError(""); setNotice("");
    saving.current = true; setBusy(true);
    try {
      const workshopHours = validateHours(plan);
      const response = await fetch("/api/settings", {
        method:"PUT", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({workshopHours, previousHours:base})
      }).catch(() => null);
      const result = await response?.json().catch(() => null);
      const next = readHours(result?.openingHours);
      if (!response?.ok || !next) throw new Error(result?.error || "Speicherung nicht bestätigt. Bitte neu laden und prüfen.");
      setPlan(next); setBase(result.openingHours); onSaved(result.openingHours);
      setNotice(next.confirmed ? "Bestätigte Zeiten gespeichert." : "Entwurf gespeichert. Terminvorschläge sind ausgeschaltet.");
    } catch (e) { setError(e instanceof Error ? e.message : "Speichern fehlgeschlagen."); }
    finally { setBusy(false); saving.current=false; }
  }
  return <form onSubmit={save} className="space-y-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="max-w-2xl">Vorschläge dauern 60 Minuten und liegen innerhalb der Arbeitszeiten. Jede Anfrage muss persönlich bestätigt werden.</p>
      <span className="rounded-md bg-slate-100 px-3 py-2 text-xs font-bold dark:bg-white/10">
        {current?.confirmed ? "Wochenplan bestätigt" : "Terminvorschläge aus"}
      </span>
    </div>
    {base && !current && <p className="break-words rounded-md bg-amber-50 p-3 text-amber-950">Bisherige Angabe ohne automatische Vorschläge: {base}. Beim Speichern wird sie durch den Wochenplan ersetzt.</p>}
    <fieldset disabled={busy} className="min-w-0 space-y-4">
      <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {dayNames.map((day,i) => {
          const row = plan.days[i];
          return <div key={day} className="min-w-0 self-start rounded-lg border border-slate-200 px-3 py-2 dark:border-white/15">
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 font-bold">
              <input type="checkbox" className="h-5 w-5 accent-red-600" checked={!!row} aria-label={day}
                onChange={e => changeDay(i,e.target.checked ? {from:"",to:"",breaks:[]} : null)} />
              {day}<span className="ml-auto text-xs font-medium opacity-80">{row ? "Geöffnet" : "Geschlossen"}</span>
            </label>
            {row && <div className="space-y-2">
              <Times label={day} value={{from:row.from,to:row.to}} change={time=>changeDay(i,{...row,...time})}/>
              {row.breaks.map((b,j) => <div key={j} className="border-t border-slate-200 dark:border-white/10">
                <div className="flex items-center justify-between text-xs font-bold">
                  Pause {j+1}
                  <button type="button" className="min-h-[44px] underline" aria-label={day+" Pause "+(j+1)+" entfernen"}
                    onClick={()=>changeDay(i,{...row,breaks:row.breaks.filter((_,k)=>k!==j)})}>Entfernen</button>
                </div>
                <Times label={day+" Pause "+(j+1)} value={b}
                  change={time=>changeDay(i,{...row,breaks:row.breaks.map((p,k)=>j===k?time:p)})}/>
              </div>)}
              <button type="button" aria-label={day+" Pause hinzufügen"} className="fek-action secondary w-full" disabled={row.breaks.length>=12}
                onClick={()=>changeDay(i,{...row,breaks:[...row.breaks,{from:"",to:""}]})}>+ Pause</button>
            </div>}
          </div>;
        })}
      </div>
      <div className="space-y-2">
        <h3 className="font-bold">Zusätzliche Schließtage</h3>
        <div className="flex flex-wrap items-center gap-2">
          {plan.closedDates.map((date,i)=><div key={i} className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:w-60">
            <input className="fek-edit-input" aria-label={"Schließtag "+(i+1)} type="date" required value={date}
              onChange={e=>edit({closedDates:plan.closedDates.map((d,k)=>i===k?e.target.value:d)})}/>
            <button type="button" aria-label={"Schließtag "+(i+1)+" entfernen"} className="fek-action secondary min-w-[44px]"
              onClick={()=>edit({closedDates:plan.closedDates.filter((_,k)=>k!==i)})}>×</button>
          </div>)}
          <button type="button" className="fek-action secondary" disabled={plan.closedDates.length>=366}
            onClick={()=>edit({closedDates:[...plan.closedDates,""]})}>+ Schließtag</button>
        </div>
      </div>
      <label className="flex min-h-[44px] cursor-pointer items-center gap-3 font-bold">
        <input className="h-5 w-5 shrink-0 accent-red-600" type="checkbox" checked={plan.confirmed} onChange={e=>edit({confirmed:e.target.checked})}/>
        Zeiten geprüft und für Terminvorschläge freigeben
      </label>
      {dirty && <p className="text-sm" role="status">{plan.confirmed ? "Noch nicht gespeichert. Bis zum Speichern gilt der bisherige Plan." : "Speichern ohne Freigabe schaltet alle Terminvorschläge aus. Manuelle Anfragen bleiben möglich."}</p>}
      <button className="fek-action primary" disabled={!dirty || busy}>{busy ? "Wird gespeichert…" : plan.confirmed ? "Wochenplan speichern" : "Als Entwurf speichern"}</button>
    </fieldset>
    {error && <p role="alert" className="font-bold text-red-700 dark:text-red-300">{error}</p>}
    {notice && <p role="status" className="font-bold">{notice}</p>}
  </form>;
}
