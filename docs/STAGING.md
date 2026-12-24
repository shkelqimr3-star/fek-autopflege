# Staging – testimi i faturimit

**Mos krijo kurrë faturë testuese në production. Faturat dhe pozicionet nuk fshihen.** Biznesi nuk ka ende Steuernummer reale. `TEST-123` është vetëm për staging; nuk duhet të përdoret në dokumente për klientët.

## Neon
- Krijo branch `staging` nga production sipas [DATABASE.md](DATABASE.md).
- Apliko dhe verifiko migrimet vetëm në staging. Kontrollo lidhjen direkte të staging për komandat Prisma dhe lidhjen pooled të staging për aplikacionin.
- Branch-i kopjon të dhënat e prindit, prandaj kufizo aksesin; mos përdor kontakte realë në prova dhe mos dërgo njoftime për klientë realë. Për teste me të dhëna sintetike tërësisht, përdor një databazë staging bosh të inicializuar me bootstrap, jo të dhëna reale.

## Vercel Preview
1. Në Vercel hap projektin `fek-autopflege` → Settings → Environment Variables.
2. Shto `FEK_DATABASE_URL` me URL-në pooled të branch-it Neon **staging**. Zgjidh vetëm **Preview**, specifiko Git branch `fix/pre-launch-hardening`. Mos zgjidh Production apo All Environments, mos zëvendëso lidhjen e Production.
3. Vendos `FEK_AUTH_SECRET` të veçantë (të paktën 32 karaktere) dhe `FEK_SETUP_CODE` të veçantë vetëm për Preview/atë branch. Mos ripërdor sekretet e Production. Kufizo qasjen te Preview me Deployment Protection.
4. PR-i e ka ndaluar deployment-in automatik të këtij branch-i në `vercel.json`. Vetëm pasi të jenë konfiguruar variablat Preview dhe pasi të miratohet testimi, hiq këtë kufizim në branch (jo në main) dhe nis një Preview, jo Production. Kontrollo emrin e branch-it dhe mjedisin e deployment-it.
5. Hyr te Preview `/admin`; nëse nuk ka admin, bëj setup me kodin vetëm të staging. Nëse branch-i kopjon llogari reale, mos ua ndrysho fjalëkalimet në production; përdor një llogari testuese të izoluar.

## Provat
- Faturimi është i çaktivizuar si parazgjedhje. Pa `FEK_INVOICING_ENABLED=true`, Rechnung duhet të refuzohet edhe me të gjitha të dhënat provë, ndërsa Angebot pranohet. Vetëm pasi të konfirmosh izolimin staging/Preview, shto `FEK_INVOICING_ENABLED=true` si variabël vetëm për Preview të branch-it dhe mirato një Preview të ri. Asnjëherë mos e vendos për Production pa miratim të veçantë.
- Testo dy klikime paralelisht te një kërkesë: vetëm një konfirmim/konvertim duhet të kalojë; tjetri kthen 409. Kontrollo se u krijua vetëm një termin dhe maksimumi një urdhër. Provo edhe dy urdhra radhazi (format 6 shifra, numra unikë), verifiko që ora në kalendar përputhet me orën e zgjedhur në Gjermani, dhe që mekaniku nuk mund të ndryshojë çmimet apo statuset BEZAHLT/ABGEHOLT.
- Tek Einstellungen plotëso Firmenname dhe Anschrift **provë**, pa Steuernummer. Krijo një klient provë, një Angebot pa Leistungsdatum (duhet të kalojë), pastaj Rechnung (duhet të refuzohet).
- Vendos `TEST-123` si Steuernummer në **staging vetëm**.
- Krijo Rechnung pa Leistungsdatum (refuzohet), pastaj me Leistungsdatum (kalon).
- Verifiko PDF, numrin, snapshot-in, statusin dhe trigger-at sipas [DATABASE.md](DATABASE.md).
- Mos e dërgo PDF-në provë te klienti dhe mos përdor të dhënat testuese për kontabilitet. Mos e kopjo branch-in staging ose konfigurimin e tij në production.

Pas testimit hiq variablin Preview `FEK_INVOICING_ENABLED` ose vendose false dhe mos e aktivizo në Production. Pas miratimit tonë, kur biznesi ka dokumentet e kërkuara, aktivizimi në Production bëhet vetëm nga pronari i konfigurimit të Vercel dhe me deployment të autorizuar, jo nga paneli i mekanikut.

Pas testimit, fshi vetëm branch-in i cili është krijuar posaçërisht për staging, nëse nuk nevojitet më, ose mbaje të izoluar; mos u përpiq të fshish faturat individuale. Hiq variablat Preview të branch-it nëse staging nuk përdoret më.

Burime: [Vercel environment variables](https://vercel.com/docs/environment-variables), [Vercel Git configuration](https://vercel.com/docs/project-configuration/git-configuration), [Neon test branches](https://neon.com/docs/guides/branching-test-queries).
