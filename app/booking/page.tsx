"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, Check, CheckCircle2, CircleHelp, Sparkles, ShieldCheck, Send, Wrench, Phone, MessageCircle, X } from "lucide-react";
import Link from "next/link";
import { MAX_BOOKING_SERVICES, isWorkshopService, normalizeBookingService, workshopServiceGroups } from "@/lib/booking-services";
import { QUOTE_HREF } from "@/lib/online-request";
import { AvailableTimes } from "@/components/available-times";
import { BookingPhotoUpload } from "@/components/booking-photo-upload";
import { WorkshopServiceIcon } from "@/components/workshop-service-icon";
import styles from "./service-picker.module.css";

const services = [
  { label: "Fahrzeugpolitur", icon: Sparkles, description: "Lackpflege und neuer Glanz" },
  { label: "Keramikversiegelung", icon: ShieldCheck, description: "Schutz und Pflege für den Lack" },
  { label: "KFZ-Service", icon: Wrench, description: "Technische Anliegen rund ums Fahrzeug" },
  { label: "Sonstiges", icon: CircleHelp, description: "Individuelle Anfrage oder Beratung" }
];
const steps = ["Leistung", "Fahrzeug & Termin", "Kontakt"];
const initial = { mileage:"", vehicleBrand: "", vehicleModel: "", licensePlate: "", preferredDate: "", preferredTime: "", customerName: "", phone: "", email: "", message: "", gdprConsent: false };
type Details = typeof initial;

export default function BookingPage() {
  const [values, setValues] = useState(initial);
  const [quote,setQuote]=useState(false);
  const [selectedServices,setSelectedServices]=useState<string[]>([]);
  const [photos,setPhotos]=useState<string[]>([]);
  const [processingPhotos,setProcessingPhotos]=useState(false);
  const [step, setStep] = useState(0);
  const [workshopOpen, setWorkshopOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const requestKey = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const changedStep = useRef(false);
  const [closedDate,setClosedDate] = useState("");
  const closed = !quote && !!values.preferredDate && values.preferredDate === closedDate;
  const [today, setToday] = useState("");
  useEffect(() => {
    const params=new URLSearchParams(location.search);
    setQuote(params.get("anfrage")==="angebot");
    const service = normalizeBookingService(params.get("service"));
    if (service) { setSelectedServices([service]); setWorkshopOpen(isWorkshopService(service)); }
    setToday(new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date()));
  }, []);
  useEffect(() => {
    if (changedStep.current) {
      heading.current?.focus({preventScroll:true});
      window.scrollTo({top:0, behavior:"instant"});
    }
  }, [step, done]);
  const update = <K extends keyof Details>(key: K, value: Details[K]) => setValues(v => ({...v, ...(key==="preferredDate" && value!==v.preferredDate ? {preferredTime:""} : {}), [key]:value}));
  const selectService = (label: string) => {
    setError("");
    if(selectedServices.includes(label)){setSelectedServices(items=>items.filter(item=>item!==label));return;}
    const next=label!=="KFZ-Service"&&isWorkshopService(label)?selectedServices.filter(item=>item!=="KFZ-Service"):selectedServices;
    if(next.length>=MAX_BOOKING_SERVICES){setError("Bitte wählen Sie maximal acht Leistungen.");return;}
    setSelectedServices([...next,label]);
  };
  const selectCategory = (label: string) => {
    if (label === "KFZ-Service") setWorkshopOpen(open => !open);
    else selectService(label);
  };
  const selectedWorkshop=selectedServices.filter(isWorkshopService);
  const selected=(label:string)=>selectedServices.includes(label);
  const summary=()=>selectedServices.length?<ul className={styles.summaryList}>{selectedServices.map(service=><li key={service}><Check size={14} aria-hidden="true"/>{service}</li>)}</ul>:<strong>Leistung auswählen</strong>;
  const go = (n: number) => { changedStep.current = true; setStep(n); setError(""); };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (step === 0 && !selectedServices.length) { setError("Bitte wählen Sie eine Leistung."); return; }
    if (step === 1 && closed) return;
    if (step < 2) { go(step + 1); return; }
    if (submitting.current || processingPhotos) return;
    submitting.current = true;
    setBusy(true); setError("");
    const controller = new AbortController();
    const timeout = window.setTimeout(()=>controller.abort(),30000);
    try {
      requestKey.current ??= crypto.randomUUID();
      const response = await fetch("/api/booking/request", {method:"POST", signal:controller.signal, headers:{"Content-Type":"application/json","Idempotency-Key":requestKey.current}, body:JSON.stringify({...values, kind:quote?"quote":"appointment", services:selectedServices, photos, whatsapp:values.phone})});
      const result = await response.json().catch(() => null);
      if (response.status >= 500 || !result) throw new Error();
      if (!response.ok) {
        if (!quote && response.status === 409) go(1);
        setError(result.error || "Ihre Anfrage konnte nicht gesendet werden.");
        return;
      }
      if (!result.id) throw new Error();
      changedStep.current = true; setDone(true);
    } catch { setError("Eingang nicht bestätigt. Bitte in diesem Formular unverändert erneut senden oder uns anrufen."); }
    finally { window.clearTimeout(timeout); submitting.current = false; setBusy(false); }
  };
  const field = (name: Exclude<keyof Details, "gdprConsent">, label: string, type = "text", required = true, autoComplete?: string, placeholder?: string) => (
    <label className="fek-book-field">{label}<input name={name} type={type} required={required} min={type === "date" ? today : type==="number"?0:undefined} max={type==="number"?2000000:undefined} value={values[name]} autoComplete={autoComplete} placeholder={placeholder} onChange={e => update(name, e.target.value)}/></label>
  );
  return <main className="fek-book">
    <header className="fek-book-header"><Link href="/" className="fek-wordmark"><strong>F.E.K</strong><span>AUTOPFLEGE</span></Link><Link href="/" className="fek-back"><ArrowLeft size={17}/> Startseite</Link></header>
    <div className="fek-book-shell">
      {done ? <section className="fek-book-card fek-success">
        <CheckCircle2 size={54} strokeWidth={1.5}/><h1 ref={heading} tabIndex={-1}>Anfrage gesendet!</h1>
        <p>Vielen Dank, {values.customerName}. {quote?"Wir prüfen Ihr Anliegen und melden uns persönlich bei Ihnen.":"Wir melden uns bei Ihnen, um den Termin zu bestätigen."}</p>
        <div className="fek-book-summary">{summary()}{photos.length>0&&<small>{photos.length} Fahrzeugfoto(s) übermittelt</small>}<span>{values.vehicleBrand} {values.vehicleModel}</span>{!quote&&<span>{values.preferredDate.split("-").reverse().join(".")} · {values.preferredTime} Uhr (Wunschzeit)</span>}{quote&&<small>Unverbindliche Anfrage · kein Termin gebucht</small>}</div>
        <Link href="/" className="fek-book-next">Zur Startseite <ArrowRight size={18}/></Link>
      </section> : <>
        <div className="fek-book-intro"><p className="fek-eyebrow">Allmersbach im Tal</p><h1>{quote?"Kostenvoranschlag anfragen.":"Termin anfragen."}</h1><p>{quote?"Teilen Sie uns Ihr Anliegen mit. Wir prüfen die Möglichkeiten und melden uns persönlich.":"In drei einfachen Schritten. Wir bestätigen Ihren Termin persönlich."}</p><div className={styles.modeLink}>{quote?<a href="/booking">Lieber einen Termin anfragen →</a>:<a href={QUOTE_HREF}>Zuerst einen Kostenvoranschlag anfragen →</a>}</div></div>
        <ol className="fek-progress" aria-label="Fortschritt">
          {(quote?["Leistung","Fahrzeug","Kontakt"]:steps).map((label,i)=><li key={label} aria-current={i===step?"step":undefined} className={i===step?"current":i<step?"complete":""}><button type="button" disabled={i>=step || busy || processingPhotos} onClick={()=>go(i)}><span>{i<step?<Check size={16}/>:i+1}</span><strong>{label}</strong></button></li>)}
        </ol>
        <div className="fek-book-grid">
          <form onSubmit={submit} className="fek-book-card">
            <div className="fek-step" key={step}>
              <h2 tabIndex={-1} ref={heading}>{["Welche Leistungen benötigen Sie?", quote?"Ihr Fahrzeug":"Ihr Fahrzeug und Wunschtermin", "Wie erreichen wir Sie?"][step]}</h2>
              {step===0 && <div className="fek-service-options" role="group" aria-label="Leistungen auswählen"><p className={styles.helper}>Wählen Sie eine oder mehrere Leistungen.</p>
                {services.map(({label,description,icon:Icon}) => {
                  const workshop = label === "KFZ-Service";
                  const active = workshop ? selectedWorkshop.length>0 : selected(label);
                  return <div key={label} className={styles.category}>
                    <button type="button" className={active?"selected":""} {...(workshop ? { "aria-expanded": workshopOpen, "aria-controls": "workshop-services" } : { "aria-pressed": active })} onClick={()=>selectCategory(label)}>
                      <Icon className="fek-option-icon" size={25}/><span><strong>{label}</strong><small>{workshop && active ? `${selectedWorkshop.length} ausgewählt` : description}</small></span>
                      {workshop ? <ChevronDown className={workshopOpen?styles.chevronOpen:styles.chevron} size={22} aria-hidden="true"/> : <span className="fek-radio-mark">{active&&<Check size={16}/>}</span>}
                    </button>
                    {workshop && <div id="workshop-services" className={styles.details} hidden={!workshopOpen}>
                      <button type="button" className={selected("KFZ-Service") ? "selected" : ""} aria-pressed={selected("KFZ-Service")} onClick={()=>selectService("KFZ-Service")}><WorkshopServiceIcon service="KFZ-Service" className={styles.serviceIcon}/><span className={styles.serviceLabel}>Allgemeiner KFZ-Service</span><span className={styles.serviceCheck}>{selected("KFZ-Service") && <Check size={15} aria-hidden="true"/>}</span></button>
                      {workshopServiceGroups.map(group=><div key={group.title} className={styles.group}><h3>{group.title}</h3><div className={styles.options}>{group.services.map(service=><button type="button" key={service} className={selected(service)?"selected":""} aria-pressed={selected(service)} onClick={()=>selectService(service)}><WorkshopServiceIcon service={service} className={styles.serviceIcon}/><span className={styles.serviceLabel}>{service}</span><span className={styles.serviceCheck}>{selected(service)&&<Check size={15} aria-hidden="true"/>}</span></button>)}</div></div>)}
                    </div>}
                  </div>
                })}
                {selectedServices.length>0 && <div className={styles.selectionBox}><p><CheckCircle2 size={17}/> {selectedServices.length} ausgewählte {selectedServices.length===1?"Leistung":"Leistungen"}</p><div className={styles.selectionChips}>{selectedServices.map(service=><button type="button" key={service} onClick={()=>selectService(service)} aria-label={`${service} entfernen`}>{service}<X size={15}/></button>)}</div></div>}
              </div>}
              {step===1 && <div className="fek-book-fields">
                {field("vehicleBrand","Marke","text",true,undefined,"z. B. Audi")}
                {field("vehicleModel","Modell","text",true,undefined,"z. B. A3")}
                {field("licensePlate","Kennzeichen (optional)","text",false)}
                {field("mileage","Kilometerstand (optional)","number",false,undefined,"z. B. 125000")}
                {!quote&&<>{field("preferredDate","Wunschdatum","date")}<AvailableTimes onClosed={setClosedDate} date={values.preferredDate} value={values.preferredTime} onChange={time=>update("preferredTime",time)}/>{field("preferredTime","Wunschuhrzeit","time")}</>}
              </div>}
              {step===2 && <fieldset disabled={busy} className="fek-book-fields min-w-0">
                {field("customerName","Vor- und Nachname","text",true,"name")}
                {field("phone","Telefonnummer","tel",true,"tel")}
                {field("email","E-Mail (optional)","email",false,"email")}
                <label className="fek-book-field full">{quote?"Anliegen / gewünschte Arbeiten":"Nachricht (optional)"}<textarea required={quote} maxLength={2000} rows={4} value={values.message} onChange={e=>update("message",e.target.value)} placeholder={quote?"z. B. Modelljahr, Motorisierung, Geräusche oder gewünschte Arbeiten":"Was sollen wir beachten?"}/></label>
                <div className="full"><BookingPhotoUpload photos={photos} onChange={setPhotos} busy={busy} onProcessing={setProcessingPhotos}/></div>
                <label className="fek-consent full"><input type="checkbox" required checked={values.gdprConsent} onChange={e=>update("gdprConsent",e.target.checked)}/><span>Ich stimme der Verarbeitung meiner Angaben zur Bearbeitung dieser Anfrage zu. <Link href="/datenschutz" target="_blank" rel="noopener noreferrer">Datenschutz</Link></span></label>
              </fieldset>}
            </div>
            {error && <p className="fek-book-error" role="alert">{error}</p>}
            <div className="fek-book-controls">{step>0&&<button type="button" className="fek-book-prev" disabled={busy||processingPhotos} onClick={()=>go(step-1)}><ArrowLeft size={18}/> Zurück</button>}<button type="submit" className="fek-book-next" disabled={busy||processingPhotos||(step===1&&closed)}>{busy?"Wird gesendet…":step===2?"Anfrage senden":"Weiter"}{step===2?<Send size={18}/>:<ArrowRight size={18}/>}</button></div>
          </form>
          <aside className="fek-book-aside"><h3>Ihre Anfrage</h3><div className="fek-book-summary">{summary()}{photos.length>0&&<small>{photos.length} Fahrzeugfoto(s)</small>}{values.vehicleBrand&&<span>{values.vehicleBrand} {values.vehicleModel}</span>}{values.preferredDate&&<span>{values.preferredDate.split("-").reverse().join(".")} {values.preferredTime&&"· "+values.preferredTime+" Uhr"}</span>}<small>{quote?"Unverbindliche Anfrage · kein Termin gebucht":"Unverbindliche Anfrage · Termin nach Bestätigung"}</small></div><h3>Fragen?</h3><a href="tel:+4915168809303"><Phone size={18}/> 0151 68809303</a><a href="https://wa.me/4915168809303"><MessageCircle size={18}/> WhatsApp</a></aside>
        </div>
      </>}
      <footer className="fek-book-footer"><Link href="/impressum">Impressum</Link><Link href="/datenschutz">Datenschutz</Link></footer>
    </div>
  </main>;
}
