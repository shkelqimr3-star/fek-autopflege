"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, Check, CheckCircle2, CircleHelp, Sparkles, ShieldCheck, Send, Wrench, Phone, MessageCircle } from "lucide-react";
import Link from "next/link";
import { isWorkshopService, normalizeBookingService, workshopServiceGroups } from "@/lib/booking-services";
import { WorkshopServiceIcon } from "@/components/workshop-service-icon";
import styles from "./service-picker.module.css";

const services = [
  { label: "Fahrzeugpolitur", icon: Sparkles, description: "Lackpflege und neuer Glanz" },
  { label: "Keramikversiegelung", icon: ShieldCheck, description: "Schutz und Pflege für den Lack" },
  { label: "KFZ-Service", icon: Wrench, description: "Technische Anliegen rund ums Fahrzeug" },
  { label: "Sonstiges", icon: CircleHelp, description: "Individuelle Anfrage oder Beratung" }
];
const steps = ["Leistung", "Fahrzeug & Termin", "Kontakt"];
const initial = { serviceType: "", vehicleBrand: "", vehicleModel: "", licensePlate: "", preferredDate: "", preferredTime: "", customerName: "", phone: "", email: "", message: "", gdprConsent: false };
type Details = typeof initial;

export default function BookingPage() {
  const [values, setValues] = useState(initial);
  const [step, setStep] = useState(0);
  const [workshopOpen, setWorkshopOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const changedStep = useRef(false);
  const [today, setToday] = useState("");
  useEffect(() => {
    const service = normalizeBookingService(new URLSearchParams(location.search).get("service"));
    if (service) { setValues(v => ({...v, serviceType: service})); setWorkshopOpen(isWorkshopService(service)); }
    setToday(new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date()));
  }, []);
  useEffect(() => {
    if (changedStep.current) {
      heading.current?.focus({preventScroll:true});
      window.scrollTo({top:0, behavior:"instant"});
    }
  }, [step, done]);
  const update = <K extends keyof Details>(key: K, value: Details[K]) => setValues(v => ({...v, [key]:value}));
  const selectService = (label: string) => { update("serviceType", label); setError(""); };
  const selectCategory = (label: string) => {
    if (label === "KFZ-Service") {
      if (!isWorkshopService(values.serviceType)) selectService(label);
      setWorkshopOpen(open => !open);
    } else { selectService(label); setWorkshopOpen(false); }
  };
  const go = (n: number) => { changedStep.current = true; setStep(n); setError(""); };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (step === 0 && !values.serviceType) { setError("Bitte wählen Sie eine Leistung."); return; }
    if (step < 2) { go(step + 1); return; }
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/booking/request", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({...values, whatsapp:values.phone})});
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        setError(result.error || "Ihre Anfrage konnte nicht gesendet werden.");
        return;
      }
      changedStep.current = true; setDone(true);
    } catch { setError("Die Anfrage konnte nicht gesendet werden. Bitte versuchen Sie es erneut oder rufen Sie uns an."); }
    finally { submitting.current = false; setBusy(false); }
  };
  const field = (name: Exclude<keyof Details, "gdprConsent">, label: string, type = "text", required = true, autoComplete?: string, placeholder?: string) => (
    <label className="fek-book-field">{label}<input name={name} type={type} required={required} min={type === "date" ? today : undefined} value={values[name]} autoComplete={autoComplete} placeholder={placeholder} onChange={e => update(name, e.target.value)}/></label>
  );
  return <main className="fek-book">
    <header className="fek-book-header"><Link href="/" className="fek-wordmark"><strong>F.E.K</strong><span>AUTOPFLEGE</span></Link><Link href="/" className="fek-back"><ArrowLeft size={17}/> Startseite</Link></header>
    <div className="fek-book-shell">
      {done ? <section className="fek-book-card fek-success">
        <CheckCircle2 size={54} strokeWidth={1.5}/><h1 ref={heading} tabIndex={-1}>Anfrage gesendet!</h1>
        <p>Vielen Dank, {values.customerName}. Wir melden uns bei Ihnen, um den Termin zu bestätigen.</p>
        <div className="fek-book-summary"><strong>{values.serviceType}</strong><span>{values.vehicleBrand} {values.vehicleModel}</span><span>{values.preferredDate.split("-").reverse().join(".")} · {values.preferredTime} Uhr (Wunschzeit)</span></div>
        <Link href="/" className="fek-book-next">Zur Startseite <ArrowRight size={18}/></Link>
      </section> : <>
        <div className="fek-book-intro"><p className="fek-eyebrow">Allmersbach im Tal</p><h1>Termin anfragen.</h1><p>In drei einfachen Schritten. Wir bestätigen Ihren Termin persönlich.</p></div>
        <ol className="fek-progress" aria-label="Fortschritt">
          {steps.map((label,i)=><li key={label} aria-current={i===step?"step":undefined} className={i===step?"current":i<step?"complete":""}><button type="button" disabled={i>=step || busy} onClick={()=>go(i)}><span>{i<step?<Check size={16}/>:i+1}</span><strong>{label}</strong></button></li>)}
        </ol>
        <div className="fek-book-grid">
          <form onSubmit={submit} className="fek-book-card">
            <div className="fek-step" key={step}>
              <h2 tabIndex={-1} ref={heading}>{["Welche Leistung benötigen Sie?", "Ihr Fahrzeug und Wunschtermin", "Wie erreichen wir Sie?"][step]}</h2>
              {step===0 && <div className="fek-service-options" role="group" aria-label="Leistung auswählen">
                {services.map(({label,description,icon:Icon}) => {
                  const workshop = label === "KFZ-Service";
                  const active = workshop ? isWorkshopService(values.serviceType) : values.serviceType === label;
                  return <div key={label} className={styles.category}>
                    <button type="button" className={active?"selected":""} {...(workshop ? { "aria-expanded": workshopOpen, "aria-controls": "workshop-services" } : { "aria-pressed": active })} onClick={()=>selectCategory(label)}>
                      <Icon className="fek-option-icon" size={25}/><span><strong>{label}</strong><small>{workshop && active && values.serviceType !== label ? values.serviceType : description}</small></span>
                      {workshop ? <ChevronDown className={workshopOpen?styles.chevronOpen:styles.chevron} size={22} aria-hidden="true"/> : <span className="fek-radio-mark">{active&&<Check size={16}/>}</span>}
                    </button>
                    {workshop && <div id="workshop-services" className={styles.details} hidden={!workshopOpen}>
                      <button type="button" className={values.serviceType === "KFZ-Service" ? "selected" : ""} aria-pressed={values.serviceType === "KFZ-Service"} onClick={()=>selectService("KFZ-Service")}><WorkshopServiceIcon service="KFZ-Service" className={styles.serviceIcon}/><span className={styles.serviceLabel}>Allgemeiner KFZ-Service</span><span className={styles.serviceCheck}>{values.serviceType === "KFZ-Service" && <Check size={15} aria-hidden="true"/>}</span></button>
                      {workshopServiceGroups.map(group=><div key={group.title} className={styles.group}><h3>{group.title}</h3><div className={styles.options}>{group.services.map(service=><button type="button" key={service} className={values.serviceType===service?"selected":""} aria-pressed={values.serviceType===service} onClick={()=>selectService(service)}><WorkshopServiceIcon service={service} className={styles.serviceIcon}/><span className={styles.serviceLabel}>{service}</span><span className={styles.serviceCheck}>{values.serviceType===service&&<Check size={15} aria-hidden="true"/>}</span></button>)}</div></div>)}
                    </div>}
                  </div>
                })}
                {values.serviceType && <p className={styles.selected}><CheckCircle2 size={17}/> Ausgewählt: <strong>{values.serviceType}</strong></p>}
              </div>}
              {step===1 && <div className="fek-book-fields">
                {field("vehicleBrand","Marke","text",true,undefined,"z. B. Audi")}
                {field("vehicleModel","Modell","text",true,undefined,"z. B. A3")}
                {field("licensePlate","Kennzeichen (optional)","text",false)}
                {field("preferredDate","Wunschdatum","date")}
                {field("preferredTime","Wunschuhrzeit","time")}
              </div>}
              {step===2 && <div className="fek-book-fields">
                {field("customerName","Vor- und Nachname","text",true,"name")}
                {field("phone","Telefonnummer","tel",true,"tel")}
                {field("email","E-Mail (optional)","email",false,"email")}
                <label className="fek-book-field full">Nachricht (optional)<textarea rows={3} value={values.message} onChange={e=>update("message",e.target.value)} placeholder="Was sollen wir beachten?"/></label>
                <label className="fek-consent full"><input type="checkbox" required checked={values.gdprConsent} onChange={e=>update("gdprConsent",e.target.checked)}/><span>Ich stimme der Verarbeitung meiner Angaben zur Bearbeitung dieser Anfrage zu. <Link href="/datenschutz" target="_blank" rel="noopener noreferrer">Datenschutz</Link></span></label>
              </div>}
            </div>
            {error && <p className="fek-book-error" role="alert">{error}</p>}
            <div className="fek-book-controls">{step>0&&<button type="button" className="fek-book-prev" disabled={busy} onClick={()=>go(step-1)}><ArrowLeft size={18}/> Zurück</button>}<button type="submit" className="fek-book-next" disabled={busy}>{busy?"Wird gesendet…":step===2?"Anfrage senden":"Weiter"}{step===2?<Send size={18}/>:<ArrowRight size={18}/>}</button></div>
          </form>
          <aside className="fek-book-aside"><h3>Ihre Anfrage</h3><div className="fek-book-summary"><strong>{values.serviceType||"Leistung auswählen"}</strong>{values.vehicleBrand&&<span>{values.vehicleBrand} {values.vehicleModel}</span>}{values.preferredDate&&<span>{values.preferredDate.split("-").reverse().join(".")} {values.preferredTime&&"· "+values.preferredTime+" Uhr"}</span>}<small>Unverbindliche Anfrage · Termin nach Bestätigung</small></div><h3>Fragen?</h3><a href="tel:+4915168809303"><Phone size={18}/> 0151 68809303</a><a href="https://wa.me/4915168809303"><MessageCircle size={18}/> WhatsApp</a></aside>
        </div>
      </>}
      <footer className="fek-book-footer"><Link href="/impressum">Impressum</Link><Link href="/datenschutz">Datenschutz</Link></footer>
    </div>
  </main>;
}
