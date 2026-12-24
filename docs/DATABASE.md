# Migrimet dhe databaza

**Këto hapa i ekzekuton vetëm pronari, pas miratimit.** Asnjë migrim nuk duhet të ekzekutohet gjatë build-it. Mos ekzekuto `db push --force-reset`, `migrate reset` ose seed kundër databazës reale. Mos kopjo URL-të me fjalëkalime në GitHub, log ose chat.

## 1. Krijo një branch Neon për testim

1. Në [Neon Console](https://console.neon.tech), hap projektin F.E.K Autopflege → Branches → New Branch.
2. Emri: `staging`; zgjidh branch-in **production** si parent dhe momentin më të fundit. Kontrollo që branch-i i ri ka ID tjetër.
3. Zgjidh branch-in `staging` → Connect → databazën `fek_autopflege`. Për migrimet përdor lidhjen direkte (jo pooled). Verifiko në dialog që hosti i lidhjes është ai i staging, jo i production.
4. Mos i përdor të dhënat e klientëve realë për testim. Kufizo aksesin e branch-it dhe të Preview. Për konfigurimin e aplikacionit ndiq [STAGING.md](STAGING.md).

## 2. Kontrollo gjendjen ekzistuese dhe apliko SQL vetëm në staging

Në SQL Editor zgjidh **staging** dhe databazën `fek_autopflege` para çdo ekzekutimi. Kontrollo objektet ekzistuese:

```sql
SELECT to_regclass('public."AuthSession"'), to_regclass('public."RateLimit"');
SELECT column_name, data_type FROM information_schema.columns
WHERE table_schema='public' AND table_name='Invoice' AND column_name='snapshot';
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
WHERE conname IN ('Invoice_customerId_fkey', 'AuthSession_userId_fkey');
SELECT tablename, rulename, definition FROM pg_rules
WHERE schemaname='public' AND tablename IN ('Invoice', 'InvoiceItem');
SELECT tablename, indexname FROM pg_indexes
WHERE schemaname='public' AND tablename IN ('AuthSession', 'RateLimit');
SELECT to_regclass('public._prisma_migrations');
SELECT column_name, data_type, column_default, is_nullable FROM information_schema.columns
WHERE table_schema='public' AND table_name='CompanySettings' AND column_name='nextOrderNumber';
```

Sigurohu që `AuthSession`, `RateLimit`, indekset e tyre, `Invoice.snapshot` dhe FK me `ON DELETE RESTRICT` ekzistojnë. Migrimet historike **nuk janë idempotente**: mos i ekzekuto sërish nëse objektet ekzistojnë. Nëse mungon një pjesë e një migrimi historik, ndalo dhe kontrollo me zhvilluesin, jo me reset.

Nëse një migrim historik mungon plotësisht, apliko përmbajtjen e tij (vetëm pas kontrollit të varësive):
- `prisma/migrations/20261223_invoice_retention/migration.sql`
- `prisma/migrations/20261223_security/migration.sql`

Në databazën staging me migrimet historike të aplikuara, kopjo të gjithë përmbajtjen e `prisma/migrations/20261224_invoice_triggers/migration.sql` në SQL Editor dhe ekzekutoje një herë. Skedari përfshin transaksionin BEGIN/COMMIT; nëse dështon, mos e shëno si të aplikuar. Nëse trigger-at janë tashmë të instaluar, mos e përsërit pa kontroll.

Pastaj apliko një herë `prisma/migrations/20261224_order_sequence/migration.sql` vetëm nëse `CompanySettings.nextOrderNumber` mungon; verifiko tipin INTEGER, NOT NULL dhe default 1. Kjo nuk ndryshon numrat e urdhrave ekzistues. Kolona e re duhet të ekzistojë **para** publikimit të aplikacionit. Kontrollo gjithashtu, me një SELECT, që nuk ka urdhra të vjetër me formatin e ri gjashtëshifror (nëse ka, ndalo dhe kërko rishikim të sekuencës; mos rishkruaj numrat).

Verifiko:

```sql
SELECT tablename, rulename FROM pg_rules
WHERE schemaname='public' AND rulename IN ('invoice_no_delete','invoice_item_no_delete');
SELECT event_object_table, trigger_name, event_manipulation, action_timing
FROM information_schema.triggers
WHERE trigger_schema='public' AND trigger_name IN
('invoice_no_delete','invoice_item_no_delete','invoice_only_status_update')
ORDER BY trigger_name;
```

Priten 0 rregulla të vjetra dhe 3 trigger-a BEFORE. Në staging krijo një klient/automjet provë dhe dokument provë përmes aplikacionit. Për provat Rechnung, aktivizo faturimin vetëm në Preview sipas STAGING.md. Kontrollo që:
- Rechnung pa Steuernummer/adresë/emër ose pa Leistungsdatum refuzohet, Angebot pa Steuernummer/Leistungsdatum pranohet.
- Rechnung me të dhënat provë ruhet dhe PDF ka snapshot-in e duhur.
- Ndryshimi i statusit funksionon. Ndryshimi i fushave të tjera (përfshirë lidhjen me urdhrin e punës), DELETE i faturës dhe DELETE i pozicionit dështojnë.

Për testimin e trigger-ave, përdor vetëm ID-në e dokumentit provë në staging. Zëvendëso placeholder-at; mos përdor ID të klientit real. Ekzekuto secilin bllok veçmas, me ROLLBACK edhe pas një gabimi:

```sql
BEGIN;
UPDATE "Invoice" SET "status"='BEZAHLT' WHERE id='<TEST_INVOICE_ID>';
ROLLBACK;
```

```sql
BEGIN;
UPDATE "Invoice" SET "total"="total"+1 WHERE id='<TEST_INVOICE_ID>';
ROLLBACK;
```

```sql
BEGIN;
DELETE FROM "InvoiceItem" WHERE id='<TEST_ITEM_ID>';
ROLLBACK;
```

```sql
BEGIN;
DELETE FROM "Invoice" WHERE id='<TEST_INVOICE_ID>';
ROLLBACK;
```

Blloku i parë duhet të ndryshojë 1 rresht para rollback; të tjerët duhet të hedhin exception. Nëse editori ndalon ekzekutimin në exception, bëj `ROLLBACK;` para provës tjetër. Mos vazhdo në production nëse një kontroll dështon.

## 3. Regjistro migrimet ekzistuese në historikun Prisma

FK `AuthSession_userId_fkey` ruan sjelljen historike `ON DELETE CASCADE ON UPDATE NO ACTION`: skema Prisma dhe bootstrap-i e deklarojnë shprehimisht. Nuk nevojitet ndryshim i FK-së në databazën ekzistuese.

Struktura ruan dy migrimet historike pa ndryshim dhe shton migrimin e trigger-ave dhe sekuencën e urdhrave. Nuk ka migrim fillestar që krijon gjithë tabelat: databaza ekzistuese u inicializua jashtë Prisma Migrate. Për databazë **plotësisht bosh** përdoret `prisma/bootstrap.sql` një herë; pas verifikimit të skemës dhe trigger-ave regjistro të katër migrimet. Mos përdor bootstrap për databazë ekzistuese.

Në një shell të dedikuar, nga checkout-i i këtij branch-i, me Prisma 5 të instaluar:
```bash
git switch fix/pre-launch-hardening
read -r -s -p 'Neon STAGING direct URL: ' FEK_DATABASE_URL; printf '\n'
export FEK_DATABASE_URL
npx prisma migrate status --schema prisma/schema.prisma
```

Kontrollo hostin që tregon Prisma: duhet të jetë ai i staging. Nëse statusi tregon migrimet si të paregjistruara, ekzekuto vetëm komandat për migrimet që janë provuar tashmë të aplikuara fizikisht dhe nuk kanë hyrje të suksesshme në `_prisma_migrations`:

```bash
npx prisma migrate resolve --applied 20261223_invoice_retention --schema prisma/schema.prisma
npx prisma migrate resolve --applied 20261223_security --schema prisma/schema.prisma
npx prisma migrate resolve --applied 20261224_invoice_triggers --schema prisma/schema.prisma
npx prisma migrate resolve --applied 20261224_order_sequence --schema prisma/schema.prisma
npx prisma migrate status --schema prisma/schema.prisma
unset FEK_DATABASE_URL
```

`resolve --applied` shënon historikun; nuk aplikon DDL. Mos shëno migrim të paaplikuar dhe mos përsërit resolve për migrim të regjistruar me sukses. Nëse ka checksum të ndryshëm, migrim të dështuar ose drift (p.sh. FK i AuthSession nuk përputhet me ON DELETE CASCADE dhe ON UPDATE NO ACTION), ndalo dhe kërko rishikim; skedarët e vjetër nuk ndryshohen. Mos përdor `migrate dev` kundër staging me të dhëna ose production.

## 4. Production vetëm pas testimit dhe snapshot-it manual

1. Pas miratimit, planifiko një dritare mirëmbajtjeje që të mos krijohen/ndryshohen dokumente gjatë migrimit.
2. Në Neon, krijo një snapshot manual të branch-it production (nëse funksioni është i disponueshëm në planin tënd). Krijo gjithashtu një branch kopje në pikën aktuale, p.sh. `backup-pre-invoice-triggers-20261224`, dhe ruaj një backup të pavarur. Verifiko rikthimin në një branch të veçantë. Nëse snapshot-i nuk është i disponueshëm ose nuk ke backup të verifikuar, **ndalo** dhe vendos strategjinë e rikthimit para migrimit.
3. Në SQL Editor zgjidh branch-in **production**, kontrollo hostin dhe gjendjen sipas hapit 2; krahaso numrin e rreshtave të faturave dhe pozicioneve para/pas. Apliko vetëm `20261224_invoice_triggers/migration.sql` dhe `20261224_order_sequence/migration.sql` nëse dy migrimet historike janë tashmë fizikisht të aplikuara dhe objektet e reja mungojnë. Verifiko edhe mungesën e numrave të vjetër me formatin e ri dhe kolonën e re para deploy-it. Mos zbato bootstrap. Verifiko objektet/numrat me SELECT, jo me faturë provë.
4. Hap shell të ri; për historikun përdor URL-në direkte të production, vetëm pas konfirmimit të hostit. Ekzekuto status dhe vetëm resolve për migrimet fizikisht të aplikuara, por jo të regjistruara:

```bash
read -r -s -p 'Neon PRODUCTION direct URL: ' FEK_DATABASE_URL; printf '\n'
export FEK_DATABASE_URL
npx prisma migrate status --schema prisma/schema.prisma
# Vetëm për migrimet që aplikohen fizikisht dhe ende nuk figurojnë në historik:
npx prisma migrate resolve --applied 20261223_invoice_retention --schema prisma/schema.prisma
npx prisma migrate resolve --applied 20261223_security --schema prisma/schema.prisma
npx prisma migrate resolve --applied 20261224_invoice_triggers --schema prisma/schema.prisma
npx prisma migrate resolve --applied 20261224_order_sequence --schema prisma/schema.prisma
npx prisma migrate status --schema prisma/schema.prisma
unset FEK_DATABASE_URL
```

5. Nëse çdo verifikim kalon, mirato PR-in dhe planifiko publikimin veçmas. Mos krijo fatura provë në production. Mbaj faturimin e çaktivizuar: mos vendos `FEK_INVOICING_ENABLED=true` në Production derisa të ketë miratim të veçantë dhe të dhënat ligjore. Nëse ka problem, ndalo dhe përdor planin e rikthimit; mos fshi rreshta dhe mos rikthe snapshot mbi shkrime të reja pa vlerësuar humbjen e të dhënave.

Burime: [Neon branching](https://neon.com/docs/introduction/branching), [Prisma baselining](https://www.prisma.io/docs/orm/prisma-migrate/workflows/baselining), [Prisma hotfixes](https://www.prisma.io/docs/orm/prisma-migrate/workflows/patching-and-hotfixing).

### Fahrzeugdokumentation (nach dem Release PR #5)
Die additive Migration `20261224_work_order_documentation` legt zwei Tabellen an, ohne Bestandsdaten zu ändern. Sie muss vor dem App-Release auf Staging und anschließend nach verifiziertem frischem Production-Backup auf Production angewendet und in Prisma registriert werden. **Kein Bootstrap oder db push in Production.** Foto- und Signaturdaten werden ausschließlich über die authentifizierte, auftragsbezogene Dokumentations-API ausgeliefert; das allgemeine Dashboard und Exporte erhalten sie nicht. Je Phase sind fünf verkleinerte Bilder (max. 500 KB je Bild) vorgesehen. Die vorliegende Kundenbestätigung ist eine dokumentierte Annahmebestätigung, keine qualifizierte elektronische Signatur. Nach Unterschrift sind die Annahmenotiz und Vorher-Fotos über die App gesperrt. Abgerechnete/abgeholte Aufträge sind nicht veränderbar; Aufträge mit Dokumentation sind durch restriktive Fremdschlüssel vor versehentlicher Löschung geschützt.
