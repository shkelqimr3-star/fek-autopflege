import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, Sparkles, ShieldCheck, Wrench, MapPin, Phone, Mail, MessageCircle, CalendarDays, LayoutGrid, ClipboardCheck, CheckCircle2 } from "lucide-react";
import { FileText } from "lucide-react";
import { QUOTE_HREF } from "@/lib/online-request";
import { PolishComparison } from "@/components/polish-comparison";
import { WorkshopServiceIcon } from "@/components/workshop-service-icon";
import { HomeMotion } from "@/components/home-motion";
import styles from "./home.module.css";
import { bookingServiceHref, workshopServiceGroups } from "@/lib/booking-services";

const whatsapp = "https://wa.me/4915168809303";
const phone = "tel:+4915168809303";
const map = "https://www.google.com/maps/search/?api=1&query=Birkenstra%C3%9Fe%205%2C%20Allmersbach%20im%20Tal";

const services = [
  { icon: Sparkles, title: "Fahrzeugpolitur", desc: "Für neuen Glanz und ein gepflegtes Lackbild. Wir beraten Sie passend zum Zustand Ihres Fahrzeugs.", style: "polish" },
  { icon: ShieldCheck, title: "Keramikversiegelung", desc: "Schutz und Pflege für Ihren Lack. Gemeinsam finden wir die passende Versiegelung für Ihr Fahrzeug.", style: "ceramic" },
  { icon: Wrench, title: "KFZ-Service", desc: "Bei technischen Anliegen sind wir für Sie da. Fragen Sie uns nach den passenden Möglichkeiten.", style: "service" },
] as const;
const steps = [
  { icon: CalendarDays, title: "Wunschtermin wählen", text: "Leistung, Fahrzeug und Wunschzeit online angeben." },
  { icon: MessageCircle, title: "Termin abstimmen", text: "Wir melden uns persönlich zur Bestätigung." },
  { icon: ClipboardCheck, title: "Fahrzeug vorbeibringen", text: "Wir besprechen Ihr Anliegen direkt vor Ort." },
];

function Wordmark() {
  return <Link href="/" className={styles.wordmark} aria-label="F.E.K Autopflege – Startseite"><strong>F.E.K<span className={styles.brandDot}>.</span></strong><span>AUTOPFLEGE</span></Link>;
}

export default function Home() {
  return (
    <main className={styles.home} id="fek-public-home">
      <HomeMotion/>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Wordmark/>
          <nav aria-label="Hauptnavigation" className={styles.desktopNav}>
            <a href="#leistungen">Leistungen</a><a href="#vorher-nachher">Vorher / Nachher</a><a href="#ablauf">Ablauf</a><a href="#kontakt">Kontakt</a>
          </nav>
          <a className={styles.headerCall} href={phone}><Phone size={17} aria-hidden="true"/><span>Anrufen</span></a>
        </div>
      </header>

      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroImage}>
          <Image src="/fek-hero.webp" alt="" fill priority sizes="100vw" className={styles.heroPhoto}/>
        </div>
        <div className={styles.heroShade}/>
        <div className={styles.heroInner}>
          <p className={styles.location}><MapPin size={16}/> Allmersbach im Tal</p>
          <h1 id="hero-title">Glanz bis<br/>ins <em>Detail.</em></h1>
          <p className={styles.lead}>Fahrzeugpolitur, Keramikversiegelung und KFZ-Service. Persönlich abgestimmt auf Ihr Fahrzeug.</p>
          <div className={styles.heroActions}>
            <Link href="/booking" className={styles.primary}>Termin anfragen <ArrowUpRight size={20}/></Link>
            <a href={whatsapp} className={styles.secondary}><MessageCircle size={19}/> WhatsApp</a>
          </div>
          <Link href={QUOTE_HREF} className={styles.heroQuote}><FileText size={17}/> Kostenvoranschlag anfragen <ArrowRight size={16}/></Link>
          <p className={styles.heroNote}><CheckCircle2 size={15}/> Unverbindlich anfragen · Termine nach Absprache</p>
        </div>
        <div className={styles.heroBottom}><a href="#leistungen" className={styles.discover}><ArrowDown size={16}/> Leistungen entdecken</a><span>Symbolbild</span></div>
      </section>

      <section id="leistungen" className={styles.services}>
        <div className={styles.wrap}>
          <div className={styles.sectionHeading} data-home-reveal>
            <div><p className={styles.eyebrow}>Unsere Leistungen</p><h2>Pflege. Schutz.<br/> <em>Service.</em></h2></div>
            <p>Wählen Sie, was Ihr Fahrzeug braucht. Ihren Wunschtermin können Sie direkt online anfragen.</p>
          </div>
          <div className={styles.serviceGrid}>
            {services.map(({icon: Icon,title,desc,style})=>(
              <article className={styles.serviceCard} key={title} data-home-reveal>
                <div className={`${styles.serviceVisual} ${styles[style]}`} aria-hidden="true"><div className={styles.orbit}/><Icon size={64} strokeWidth={1.25}/></div>
                <div className={styles.serviceBody}>
                  <h3>{title}</h3><p>{desc}</p>
                  {title === "KFZ-Service" ? <a href="#kfz-leistungen" className={styles.cardLink}>Leistung auswählen <ArrowRight size={18}/></a> : <Link href={bookingServiceHref(title)} className={styles.cardLink}>Termin anfragen <ArrowRight size={18}/></Link>}
                </div>
              </article>
            ))}
          </div>
          <div id="kfz-leistungen" className={styles.workshopCatalog} data-home-reveal>
            <div className={styles.catalogHead}><div><h3>KFZ-Service im Detail</h3><p>Wählen Sie Ihr Anliegen. Wir bestätigen die Möglichkeiten und den Termin persönlich.</p></div><Link href={bookingServiceHref("KFZ-Service")} className={styles.catalogGeneral}>Allgemeine Anfrage <ArrowRight size={17}/></Link></div>
            <div className={styles.catalogGrid}>
              {workshopServiceGroups.map(group=><div key={group.title} className={styles.catalogGroup}><h4>{group.title}</h4><ul>{group.services.map(service=><li key={service}><Link href={bookingServiceHref(service)}><span className={styles.catalogIcon}><WorkshopServiceIcon service={service}/></span><span className={styles.catalogLabel}>{service}</span><ArrowRight className={styles.catalogArrow} size={15} aria-hidden="true"/></Link></li>)}</ul></div>)}
            </div>
          </div>
        </div>
      </section>

      <section id="vorher-nachher" className={styles.comparisonSection}>
        <div className={styles.wrap}>
          <div className={styles.comparisonLayout}>
            <div className={styles.comparisonCopy} data-home-reveal>
              <p className={styles.eyebrow}>Vorher &amp; Nachher</p>
              <h2>Glanz, den man <em>sieht.</em></h2>
              <p>Feine Waschkratzer und matte Stellen können den Lack stumpf wirken lassen. Eine geeignete Politur kann den Glanz verbessern – abhängig vom Zustand Ihres Fahrzeugs.</p>
              <ul><li><CheckCircle2 size={18}/> Weniger sichtbare feine Kratzer</li><li><CheckCircle2 size={18}/> Klarere Reflexionen und mehr Glanz</li></ul>
              <Link href={QUOTE_HREF+"&service=Fahrzeugpolitur"} className={styles.primary}>Politur anfragen <ArrowUpRight size={19}/></Link>
            </div>
            <PolishComparison/>
          </div>
        </div>
      </section>

      <section className={styles.quoteSection}>
        <div className={styles.wrap}>
          <div className={styles.quoteBanner}>
            <div className={styles.quoteSymbol}><FileText size={31} strokeWidth={1.6}/></div>
            <div><h2>Was kostet mein Service?</h2><p>Leistung auswählen, Fahrzeugdaten und optional Fotos senden. Wir melden uns mit einer persönlichen Einschätzung. Kein Termin erforderlich.</p></div>
            <Link href={QUOTE_HREF} className={styles.primary}>Kostenvoranschlag anfragen <ArrowRight size={18}/></Link>
          </div>
        </div>
      </section>

      <section id="ablauf" className={styles.process}>
        <div className={styles.wrap}>
          <div className={styles.processHead} data-home-reveal><p className={styles.eyebrow}>So geht’s</p><h2>Ihr Termin in drei Schritten.</h2></div>
          <ol className={styles.steps}>
            {steps.map(({icon: Icon,title,text},i)=><li key={title} data-home-reveal><div className={styles.stepIcon}><Icon size={26} strokeWidth={1.6}/><span>{i+1}</span></div><div><h3>{title}</h3><p>{text}</p></div></li>)}
          </ol>
          <Link href="/booking" className={styles.processLink}>Jetzt Wunschtermin anfragen <ArrowRight size={18}/></Link>
        </div>
      </section>

      <section id="kontakt" className={styles.contact}>
        <div className={styles.contactInner} data-home-reveal>
          <div className={styles.contactCopy}>
            <p className={styles.eyebrow}>Kontakt & Anfahrt</p>
            <h2>Wir sind für<br/>Sie da.</h2>
            <a className={styles.contactLine} href={map} target="_blank" rel="noopener noreferrer"><MapPin size={22}/><span>Birkenstraße 5<br/>71573 Allmersbach im Tal</span><ArrowUpRight size={16}/></a>
            <a className={styles.contactLine} href={phone}><Phone size={20}/><span>0151 68809303</span><ArrowUpRight size={16}/></a>
            <a className={styles.contactLine} href="mailto:f.e.k-autopflege@outlook.de"><Mail size={20}/><span>f.e.k-autopflege@outlook.de</span><ArrowUpRight size={16}/></a>
          </div>
          <div className={styles.contactActions}>
            <p>Fragen zum Service oder direkt einen Termin vereinbaren?</p>
            <Link href={QUOTE_HREF} className={styles.secondary}><FileText size={20}/> Kostenvoranschlag</Link>
            <Link href="/booking" className={styles.primary}><CalendarDays size={20}/> Termin anfragen <ArrowUpRight size={19}/></Link>
            <a href={whatsapp} className={styles.secondary}><MessageCircle size={20}/> WhatsApp schreiben</a>
            <a href={map} target="_blank" rel="noopener noreferrer" className={styles.secondary}><MapPin size={20}/> Route planen</a>
          </div>
        </div>
      </section>
      <footer className={styles.footer}><Wordmark/><div><Link href="/impressum">Impressum</Link><Link href="/datenschutz">Datenschutz</Link><Link href="/admin">Mitarbeiter-Login</Link></div></footer>
      <nav className={styles.mobileNav} aria-label="Schnellnavigation">
        <a href="#leistungen"><LayoutGrid size={21}/><span>Leistungen</span></a>
        <Link href="/booking" className={styles.mobileBooking}><CalendarDays size={21}/><span>Termin anfragen</span></Link>
        <a href={phone}><Phone size={21}/><span>Anrufen</span></a>
      </nav>
    </main>
  );
}
