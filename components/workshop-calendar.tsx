"use client";
import { germanCount } from "@/lib/german-count";
import {useState} from "react";
import {CalendarDays,ChevronLeft,ChevronRight,Plus,Pencil,AlertTriangle} from "lucide-react";
import {berlinParts, berlinBookingDate} from "@/lib/booking-time";
import {suggestedSlots} from "@/lib/availability";
import {readHours} from "@/lib/workshop-hours";
import type {Appointment, BookingRequest} from "@/lib/workshop-types";
import {formatDate,formatTime,formatAppointmentDate} from "@/lib/format";
import {addCalendarDays,appointmentStatuses,intersectAppointments,localDayKey,overlappingIds,weekDays,workflowLabels} from "@/lib/workshop-workflow";

// The calendar grid uses date labels. Convert the boundaries to workshop
// instants before comparing them with appointments, even on a travelling device.
function today() { return new Date(berlinParts(new Date()).date+"T12:00"); }
function midnight(day:Date) { return berlinBookingDate(localDayKey(day),"00:00")!; }

export function WorkshopCalendar({appointments,openingHours,pending,onCreate,onEdit,onStatusChange}:{appointments:Appointment[];openingHours?:string|null;pending:BookingRequest[];onCreate:(startsAt:string)=>void;onEdit:(a:Appointment)=>void;onStatusChange:(id:string,status:string)=>Promise<void>}){
 const [selected,setSelected]=useState(today),[busy,setBusy]=useState(false),[error,setError]=useState(""),[filter,setFilter]=useState("all");
 const days=weekDays(selected),day=new Date(selected);day.setHours(0,0,0,0);
 const week=intersectAppointments(appointments,midnight(days[0]),midnight(addCalendarDays(days[6],1))),overlaps=overlappingIds(appointments);
 const daily=intersectAppointments(week,midnight(day),midnight(addCalendarDays(day,1))).filter(a=>filter==="all"||a.status===filter);
 const create = () => {
   const date=localDayKey(day);
   const times=suggestedSlots(date,new Date(),
     appointments.filter(a=>!["STORNIERT","ABGELEHNT","ABGESCHLOSSEN"].includes(a.status))
       .map(a=>({startsAt:new Date(a.startsAt),endsAt:new Date(a.endsAt)})),
     pending.filter(r=>r.status==="ANGEFRAGT").map(r=>({
       preferredDate:r.preferredDate?new Date(r.preferredDate):null,preferredTime:r.preferredTime??null
     })),readHours(openingHours));
   onCreate(times.length ? date+"T"+times[0] : "");
 };
 const change=async(id:string,status:string)=>{if(busy)return;setBusy(true);setError("");try{await onStatusChange(id,status);}catch(e){setError(e instanceof Error?e.message:"Status konnte nicht gespeichert werden.");}finally{setBusy(false);}};
 return <div className="space-y-4">
 <section className="fek-stock-panel">
 <div className="fek-stock-toolbar"><div><h2 className="text-xl font-black">Wochenkalender</h2><p className="text-sm text-steel">{formatDate(days[0])} – {formatDate(days[6])} · {germanCount(week.length, "Termin", "Termine")}</p></div><button className="fek-action primary" onClick={create}><Plus size={18}/> Termin erstellen</button></div>
 <div className="flex flex-wrap gap-2 my-4"><button className="fek-action secondary" aria-label="Vorherige Woche" onClick={()=>setSelected(addCalendarDays(selected,-7))}><ChevronLeft size={20}/></button><button className="fek-action secondary" onClick={()=>setSelected(today())}>Heute</button><button className="fek-action secondary" aria-label="Nächste Woche" onClick={()=>setSelected(addCalendarDays(selected,7))}><ChevronRight size={20}/></button><label className="flex items-center gap-2 text-sm font-bold"><span>Datum</span><input type="date" className="fek-action secondary" value={localDayKey(selected)} onChange={e=>{if(e.target.value)setSelected(new Date(e.target.value+"T12:00"));}}/></label></div>
 <div className="fek-week-grid">{days.map(d=>{const entries=intersectAppointments(week,midnight(d),midnight(addCalendarDays(d,1)));const current=localDayKey(d)===localDayKey(selected);return <button key={localDayKey(d)} className="fek-week-day" aria-pressed={current} onClick={()=>setSelected(d)}><span>{d.toLocaleDateString("de-DE",{weekday:"short"})}</span><strong>{d.getDate()}</strong><small>{entries.length} Term.</small>{entries.some(a=>overlaps.has(a.id))&&<AlertTriangle size={14} aria-label="Überschneidung"/>}</button>;})}</div>
 </section>
 <section className="fek-stock-panel"><div className="fek-stock-toolbar"><div><h2 className="text-xl font-black">{selected.toLocaleDateString("de-DE",{weekday:"long",day:"numeric",month:"long"})}</h2><p className="text-sm text-steel">{germanCount(daily.length, "Termin", "Termine")}</p></div><label className="text-sm font-bold">Status <select className="fek-action secondary" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Alle</option>{appointmentStatuses.map(s=><option key={s} value={s}>{workflowLabels[s]}</option>)}</select></label></div>
 {error&&<p role="alert" className="text-red-600 text-sm">{error}</p>}
 {!daily.length&&<div className="fek-stock-empty"><CalendarDays size={30}/><strong>Keine Termine in dieser Ansicht</strong><button className="fek-action primary" onClick={create}>Termin erstellen</button></div>}
 {daily.map(a=><article key={a.id} className="fek-workflow-row"><div className="min-w-0 flex-1"><p className="font-black text-signal">{formatAppointmentDate(a.startsAt)} · {formatTime(a.startsAt)} – {formatAppointmentDate(a.startsAt)!==formatAppointmentDate(a.endsAt)?formatAppointmentDate(a.endsAt)+" · ":""}{formatTime(a.endsAt)}</p><h3 className="font-black text-lg break-words">{a.title}</h3><p className="text-sm text-steel break-words">{a.customer.name} · {a.vehicle.licensePlate}</p>{a.notes&&<p className="text-sm mt-2 whitespace-pre-wrap break-words">{a.notes}</p>}{overlaps.has(a.id)&&<p className="flex gap-2 items-center text-sm font-bold text-amber-700 dark:text-amber-300 mt-2"><AlertTriangle size={16}/> Überschneidung – Kapazität prüfen</p>}</div><div className="flex flex-wrap gap-2 items-center"><select disabled={busy} className="fek-action secondary" value={a.status} aria-label={"Status: "+a.title} onChange={e=>change(a.id,e.target.value)}>{appointmentStatuses.map(s=><option key={s} value={s}>{workflowLabels[s]}</option>)}</select><button className="fek-action secondary" disabled={busy} onClick={()=>onEdit(a)}><Pencil size={16}/> Bearbeiten</button></div></article>)}
 </section></div>;
}
