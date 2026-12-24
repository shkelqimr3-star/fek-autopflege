# F.E.K Autopflege – Werkstattverwaltung

Professionelle deutschsprachige Werkstattverwaltung fuer eine kleine KFZ-Werkstatt in Deutschland. Die App ist mobile-first gebaut und enthaelt Dashboard, Kunden, Fahrzeuge, Kalender, digitale Arbeitsauftraege, Angebote/Rechnungen, Lager, Erinnerungen, WhatsApp-Kommunikation, Reports, Inspektionspakete und Rollen.

## Lokal starten

Nur mit einer separaten Testdatenbank. Für die automatisierten Route-Tests Node.js 24 verwenden.

```bash
npm install
npm run db:push
npm run db:seed
npm run dev
```

Danach läuft die öffentliche Website auf `http://localhost:3000`, die interne Verwaltung unter `/admin`.
Unter /admin zeigt WerkstattPlan beim ersten Start eine Admin-Ersteinrichtung mit privatem Einrichtungscode. Danach erfolgt der Login mit E-Mail und Passwort.

Oeffentliche Terminanfragen sind ohne Login unter `/booking` erreichbar. Neue Anfragen werden als Status `angefragt` gespeichert und erscheinen im Admin-Dashboard unter `Neue Terminanfragen`.

## Datenbank

**Mos ekzekuto db push --force-reset kundër databazës reale.**

Die lokalen Datenbankbefehle nur gegen eine ausdrücklich dafür vorgesehene Testdatenbank ausführen. Für bestehende Datenbanken und Staging siehe [Datenbankmigrationen](docs/DATABASE.md) und [Staging](docs/STAGING.md).

- Prisma Schema: `prisma/schema.prisma`
- Initiales SQL-Schema (nur für leere Datenbank): `prisma/bootstrap.sql`
- PostgreSQL: separate, neue Datenbank für F.E.K
- Leerer Seed ohne Beispielkunden, mit echten Inspektionspaket-Vorlagen: `prisma/seed.ts`
- Verbindung: `.env` nach `.env.example`. FEK_DATABASE_URL muss eine neue F.E.K-Datenbank sein. FEK_AUTH_SECRET und FEK_SETUP_CODE privat setzen. Vor Veröffentlichung Impressum, Datenschutz, Leistungen, Inhaber und Kontaktdaten prüfen.

Die Oberflaeche nutzt Prisma/PostgreSQL-Daten und speichert Kunden, Fahrzeuge, Termine, Auftraege, Rechnungen, Lager, Erinnerungen, Inspektionen und Benutzer dauerhaft in der separaten Datenbank.

## PDF

PDFs werden serverseitig mit `pdfkit` erzeugt:

- Rechnungen/Angebote: `/api/pdf/invoice/[id]`
- Inspektionsberichte: `/api/pdf/inspection/[id]`

## Enthaltene Module

- Dashboard mit heutigen Terminen, offenen Auftraegen, Tagesabschluessen, Monatsumsatz, Erinnerungen und Fahrzeugen in der Werkstatt
- Kundenverwaltung mit DSGVO-Status, Kontakt- und Historienfeldern
- Fahrzeugverwaltung mit VIN, Kilometerstand, Motor, TUEV, Oelservice und Servicehistorie
- Terminverwaltung mit Werktagsslots nach 17:00 Uhr und Wochenendverfuegbarkeit
- Digitale Arbeitsauftraege mit Statusstrecke, Diagnose, Teilen, Arbeitszeit, Fotos und Notizen
- Angebote, Rechnungen, MwSt., Rabatt, Zahlungsstatus und PDF-Ausgabe
- Company-Onboarding mit Firmenprofil, Logo, Adresse, Telefon, E-Mail, Website, Steuernummer, MwSt., Rechnungsnummern und erstem Admin
- Öffentliches Kundenportal unter `/portal` fuer Terminanfragen, Fahrzeugdaten, Fotoupload und DSGVO-Einwilligung
- Impressum und Datenschutz unter `/impressum` und `/datenschutz`
- Admin-Export fuer Kunden CSV, Fahrzeuge CSV und Arbeitsauftraege PDF
- Lagerbestand mit Einkauf, Verkauf, Marge und Niedrigbestand-Warnung
- TUEV-, Oelservice-, Bremsen- und individuelle Erinnerungen
- WhatsApp-Vorlagen fuer Terminbestaetigung, fertige Inspektion und Serviceerinnerung
- Reports fuer Umsatz, offene Rechnungen, beste Kunden, Reparaturen, Teilegewinn und Statistik
- Basis Check, Premium Check und Gebrauchtwagen Check inklusive Status, Notizen, Fotos, Empfehlung, Kostenschaetzung und PDF-Bericht
- Rollen fuer Admin, Mechaniker und Nur-Lesen-Mitarbeiter
