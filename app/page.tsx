import Link from "next/link";
import { ArrowUpRight, Sparkles, ShieldCheck, Wrench, MapPin, Phone, Mail, MessageCircle, CalendarDays, ChevronRight, LayoutGrid } from "lucide-react";

const whatsapp = "https://wa.me/4915168809303";
const phone = "tel:+4915168809303";
const map = "https://www.google.com/maps/search/?api=1&query=Birkenstra%C3%9Fe%205%2C%20Allmersbach%20im%20Tal";
const services = [
  { icon: Sparkles, title: "Fahrzeugpolitur", desc: "Lackpflege für neuen Glanz. Wir besprechen den Zustand Ihres Fahrzeugs und die passende Aufbereitung.", query: "Fahrzeugpolitur" },
  { icon: ShieldCheck, title: "Keramikversiegelung", desc: "Pflege und Schutz für Ihren Fahrzeuglack. Lassen Sie sich zur passenden Versiegelung beraten.", query: "Keramikversiegelung" },
  { icon: Wrench, title: "KFZ-Service", desc: "Sie haben ein technisches Anliegen? Fragen Sie uns nach den passenden Möglichkeiten für Ihr Fahrzeug.", query: "KFZ-Service" },
];

export default function Home() {
  return (
    <main className="fek-site">
      <header className="fek-header">
        <Link href="/" className="fek-wordmark"><strong>F.E.K</strong><span>AUTOPFLEGE</span></Link>
        <nav aria-label="Hauptnavigation">
          <a href="#leistungen">Leistungen</a><a href="#kontakt">Kontakt</a>
        </nav>
        <a className="fek-small-cta" href={phone}><Phone size={17} /> <span>Anrufen</span></a>
      </header>
      <section className="fek-hero">
        <div className="fek-hero-copy">
          <p className="fek-eyebrow"><MapPin size={16}/> Allmersbach im Tal</p>
          <h1>Pflege, die man <em>sieht.</em></h1>
          <p className="fek-intro">Fahrzeugpolitur, Keramikversiegelung und KFZ-Service. Persönlich, direkt und passend zu Ihrem Fahrzeug.</p>
          <div className="fek-actions">
            <Link href="/booking" className="fek-btn fek-btn-main">Termin anfragen <ArrowUpRight size={19}/></Link>
            <a href={whatsapp} className="fek-btn fek-btn-ghost"><MessageCircle size={19}/> WhatsApp</a>
          </div>
          <p className="fek-note">Termine nach Absprache · Preise auf Anfrage</p>
        </div>
        <div className="fek-brand-panel">
          <div className="fek-logo-image" role="img" aria-label="F.E.K Autopflege – Politur Ceramic"/>
          <div className="fek-panel-caption"><span>POLITUR</span><span className="fek-dot"/><span>CERAMIC</span><span className="fek-dot"/><span>PFLEGE</span></div>
        </div>
      </section>
      <section id="leistungen" className="fek-section">
        <div className="fek-section-head"><div><p className="fek-eyebrow">Unsere Leistungen</p><h2>Für Ihr Fahrzeug.</h2></div><p>Individuell abgestimmt. Fragen Sie Ihren Wunschtermin unverbindlich an.</p></div>
        <div className="fek-service-grid">
          {services.map(({icon: Icon,title,desc,query})=>(
            <article key={title} className="fek-service">
              <div className="fek-service-icon"><Icon size={28} strokeWidth={1.6}/></div>
              <h3>{title}</h3><p>{desc}</p>
              <Link href={"/booking?service="+encodeURIComponent(query)}>Anfragen <ChevronRight size={17}/></Link>
            </article>
          ))}
        </div>
      </section>
      <section id="kontakt" className="fek-contact">
        <div><p className="fek-eyebrow">Kontakt und Anfahrt</p><h2>Wir freuen uns auf Sie.</h2>
          <p className="fek-address"><MapPin size={21} className="shrink-0"/><span>Birkenstraße 5<br/>71573 Allmersbach im Tal</span></p>
          <a className="fek-contact-link" href={phone}><Phone size={19}/> 0151 68809303</a>
          <a className="fek-contact-link" href="mailto:f.e.k-autopflege@outlook.de"><Mail size={19} className="shrink-0"/> <span className="break-all">f.e.k-autopflege@outlook.de</span></a>
        </div>
        <div className="fek-contact-actions">
          <Link className="fek-btn fek-btn-main" href="/booking"><CalendarDays size={19}/> Termin anfragen <ArrowUpRight size={19}/></Link>
          <a className="fek-btn fek-btn-ghost" href={whatsapp}><MessageCircle size={19}/> WhatsApp schreiben</a>
          <a className="fek-btn fek-btn-ghost" href={map} target="_blank" rel="noopener noreferrer"><MapPin size={19}/> Route planen</a>
        </div>
      </section>
      <footer className="fek-footer"><Link href="/" className="fek-wordmark"><strong>F.E.K</strong><span>AUTOPFLEGE</span></Link><div><Link href="/impressum">Impressum</Link><Link href="/datenschutz">Datenschutz</Link><Link href="/admin">Mitarbeiter-Login</Link></div></footer>
      <nav className="fek-mobile-nav" aria-label="Schnellnavigation">
        <a href="#leistungen"><LayoutGrid size={21}/><span>Leistungen</span></a>
        <Link href="/booking" className="fek-mobile-book"><CalendarDays size={21}/><span>Termin anfragen</span></Link>
        <a href={phone}><Phone size={21}/><span>Anrufen</span></a>
      </nav>
    </main>
  );
}
