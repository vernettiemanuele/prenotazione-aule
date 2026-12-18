# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Stato del progetto

Fasi 1–7 completate (MVP: base, grafica, prenotazioni singole, ricorrenze, orario curricolare, approvazioni e limiti, mappa, amministrazione); prossima: fase 8 (rifinitura: .ics, Docker, HTTPS, backup). **`SPEC.md` è il riferimento principale** e va letto prima di qualsiasi lavoro. L'Appendice A raccoglie le decisioni già prese con l'utente (non rimetterle in discussione); l'Appendice B è l'elenco delle aule reali ricavato da `references/PLANIMETRIE DADA 2026-2027.pdf`, da usare per il seed.

Dove la specifica non dice nulla: scegliere la soluzione più semplice e annotarla nel README, sezione "Scelte implementative".

Sviluppo per fasi (SPEC §13): un commit per ogni passo significativo, test verdi prima di passare alla fase successiva. MVP = fasi 1–7.

## Comandi

- `npm run dev` — sviluppo con SQLite (`prisma/dev.db`)
- `npm run typecheck` — `next typegen` + `tsc` (i tipi globali `PageProps`/`LayoutProps` vengono da `next typegen`)
- `npm run lint`
- `npm test` — Vitest (unit + integrazione); singolo file: `npx vitest run tests/unit/permissions.test.ts`; per nome: `npx vitest run -t "testo"`
- `npm run test:e2e` — Playwright; ricrea `prisma/e2e.db` e avvia l'app sulla porta 3200 con build in `.next-e2e`, quindi può girare accanto a `npm run dev`
- `npm run db:migrate` (migrate dev), `npm run db:seed`, `npm run db:reset`
- Dopo modifiche a `schema.prisma`: `npm run db:migrate` e poi `npx prisma generate` (Prisma 7 non rigenera il client da solo dopo `migrate dev`)

## Stack e versioni (attenzione: più recenti dei dati di addestramento)

- **Next.js 16**: il middleware si chiama `proxy.ts`; la documentazione aggiornata è in `node_modules/next/dist/docs/` (vedi `AGENTS.md`). `cacheComponents` è volutamente disattivato. `forbidden()` è abilitato con `experimental.authInterrupts`.
- **Prisma 7**: generator `prisma-client` con output in `lib/generated/prisma` (import da `@/lib/generated/prisma/client` o `/enums`), URL del DB in `prisma.config.ts`, driver adapter `@prisma/adapter-better-sqlite3` (vedi `lib/prisma-client.ts`). Preview feature `partialIndexes` attiva.
- **Auth.js v5** (beta) con provider Credentials e sessione JWT; argon2id via `@node-rs/argon2`; Zod 4; Tailwind 4; date-fns + date-fns-tz.

## Test

- I moduli che importano `server-only` funzionano in Vitest grazie a un alias verso uno stub (`vitest.config.mts`).
- I test di integrazione creano un DB SQLite temporaneo con `createTestDatabase()` (`tests/support/test-db.ts`); `lib/db.ts` legge `DATABASE_URL` all'import, quindi va impostata prima di un `import()` dinamico (vedi `tests/integration/login.test.ts`).

## Architettura e invarianti da rispettare

- **Logica di dominio pura in `/lib/booking`**: occorrenze, conflitti, chiusure, annullamenti "da qui in poi", limite settimanale, stato iniziale `PENDING`/`ACTIVE`. Niente accesso a DB o UI lì dentro: è la parte testata a fondo. Il codice che usa Prisma (servizi transazionali e letture per le pagine) va in `/lib/server`.
- **Approvazioni e limiti** in `lib/server/approval-service.ts` (logica pura in `lib/booking/limits.ts`): la scadenza delle richieste è calcolata alla lettura con `expireStaleRequests()`, da chiamare nelle pagine che mostrano richieste in attesa.
- **Mappa**: geometria pura in `lib/map.ts`, componente `components/floor-map.tsx` (riquadri HTML posizionati, condiviso da disponibilità ed editor admin), scritture in `lib/server/map-service.ts`. I filtri della disponibilità sono in `lib/server/booking-filters.ts` (`matchesFilters`), condivisi da elenco e mappa.
- **Modifiche di configurazione (SPEC §6.8)** passano tutte da `runConfigChange` (`lib/server/config-change.ts`): anteprima delle prenotazioni coinvolte, poi modifica + annullamento in blocco nella stessa transazione. Lato interfaccia `components/config-change-form.tsx`; servizi admin in `lib/server/{user,room-admin,calendar-admin}-service.ts`.
- **Gruppi di righe**: le ore prenotate insieme condividono `Booking.batchId` (in una serie: un batchId per data); l'interfaccia raggruppa con `groupBookings`. Le serie si annullano con `cancelSeries` (modi `one` / `following` / `all`).
- **I test di integrazione sulle prenotazioni** usano `tests/support/booking-fixture.ts` e passano un `now` fisso ai servizi.
- **Autorizzazione**: ogni pagina e Server Action chiama `requireUser()` / `requireRole()` da `lib/auth/session.ts`, che rilegge l'utente dal DB a ogni richiesta (il JWT contiene solo l'id). `proxy.ts` fa solo redirect al login e CSP: non è un controllo di permessi.
- **Date di calendario come stringhe `YYYY-MM-DD`** (ora di Roma) e orari `HH:mm`; helper in `lib/dates.ts`. `DateTime` solo per istanti.
- **Una riga `Booking` per aula + data + fascia.** Le prenotazioni multi-fascia e le serie sono raggruppate solo nell'interfaccia.
- **Anti doppia prenotazione a livello di database**: indice univoco parziale su (`roomId`, `date`, `timeSlotId`) per `status IN ('ACTIVE','PENDING')`. Il controllo applicativo non basta; la creazione avviene in un'unica transazione.
- **Le lezioni curricolari sono prenotazioni**: `BookingSeries`/`Booking` con `kind = LESSON`, una serie per cella (aula + giorno + fascia), bloccano lo slot come le altre, gestite solo da STAFF/ADMIN. Un'aula con lezione non è mai prenotabile (modello DADA). Ogni modifica passa da `previewTimetableChange` / `applyTimetableChange` (`lib/server/timetable-service.ts`). Compresenze in `coTeachers`, classi abbinate in `classNote`, materia in `purpose`.
- **`dati/` contiene dati personali reali** (orario e docenti della scuola): è in `.gitignore`, non va mai committata né inviata a servizi esterni.
- **Prenotazioni per fasce orarie (`TimeSlot`), mai per orari liberi.** Fuso fisso Europe/Rome, nessun calcolo manuale sulle ore (attenzione al cambio ora legale/solare).
- **Annullamenti solo logici** (`status = CANCELLED`), sempre registrati in `AuditLog`.
- **Tre ruoli** `TEACHER` / `STAFF` / `ADMIN`; autorizzazione sempre lato server (ruolo, `bookingPolicy` dell'aula, proprietà della prenotazione).
- **Identità separata dall'utente** (modello `Account` di Auth.js): il login Google arriverà dopo come provider aggiuntivo (SPEC §9), quindi `email` univoca e il login con password disattivabile via `AUTH_PASSWORD_ENABLED`.
- **Le modifiche di configurazione che toccano prenotazioni esistenti** (chiusure, aule disattivate, fasce, import orario) passano sempre da anteprima + annullamento in blocco confermato (SPEC §6.8).

## Convenzioni

- I form con anteprima e conferma si inviano con `startTransition(() => formAction(new FormData(form, submitter)))`, non con `<form action>`: React azzererebbe i campi dopo ogni risposta.
- Interfaccia: usare i componenti di `components/ui.tsx` (Button, ButtonLink, TextField, SelectField, Alert, Card, PageHeader), `StatusBadge` per gli stati delle aule e i token di colore di `app/globals.css`; niente colori Tailwind generici.

- Codice (entità, campi, identificatori) in inglese; interfaccia interamente in italiano, date `gg/mm/aaaa`, settimana da lunedì.
- Route delle pagine in italiano (`/disponibilita`, `/prenotazioni`, `/approvazioni`, `/orario`, `/admin/...`).
- Stato delle aule mai indicato solo dal colore (accessibilità).
