export default function ImpressumPage() {
  return (
    <main className="premium-shell min-h-screen px-4 py-10 text-ink dark:text-slate-100">
      <section className="premium-card mx-auto max-w-3xl rounded-md p-6">
        <div className="card-body space-y-4 text-sm leading-6 text-steel">
          <h1 className="text-3xl font-black tracking-tight text-ink dark:text-white">Impressum</h1>
          <p><strong>F.E.K Autopflege</strong><br/>Inhaber: Faton Kryeziu</p>
          <p>Birkenstraße 5<br/>71573 Allmersbach im Tal<br/>Deutschland<br/>Telefon: <a href="tel:+4915168809303">0151 68809303</a></p>
          <p>E-Mail: <a className="break-all underline" href="mailto:f.e.k-autopflege@outlook.de">f.e.k-autopflege@outlook.de</a></p>
          <p>Entwurf: Weitere geschäftsspezifische Pflichtangaben werden vor der öffentlichen Freischaltung geprüft.</p>
        </div>
      </section>
    </main>
  );
}
