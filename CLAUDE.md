# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Stato del progetto

Il repository contiene per ora solo la specifica: **`SPEC.md` è il riferimento principale** e va letto prima di qualsiasi lavoro. L'Appendice A raccoglie le decisioni già prese con l'utente (non rimetterle in discussione); l'Appendice B è l'elenco delle aule reali ricavato da `references/PLANIMETRIE DADA 2026-2027.pdf`, da usare per il seed.

Dove la specifica non dice nulla: scegliere la soluzione più semplice e annotarla nel README, sezione "Scelte implementative".

Sviluppo per fasi (SPEC §13): un commit per ogni passo significativo, test verdi prima di passare alla fase successiva. MVP = fasi 1–7.

## Comandi

Il progetto non è ancora inizializzato. Comandi previsti dalla specifica (aggiornare questa sezione quando esisteranno davvero):

- `npm run dev` — sviluppo con SQLite
- `docker compose up` — app + PostgreSQL + reverse proxy HTTPS
- Vitest per gli unit test (logica in `/lib/booking`), Playwright per gli e2e

## Stack

Next.js (App Router) + TypeScript strict, Prisma (SQLite in dev, PostgreSQL in prod), Auth.js con provider Credentials, argon2id, Zod lato client e server, Tailwind, date-fns + date-fns-tz.

## Architettura e invarianti da rispettare

- **Logica di dominio pura in `/lib/booking`**: occorrenze, conflitti, chiusure, annullamenti "da qui in poi", limite settimanale, stato iniziale `PENDING`/`ACTIVE`. Niente accesso a DB o UI lì dentro: è la parte testata a fondo.
- **Una riga `Booking` per aula + data + fascia.** Le prenotazioni multi-fascia e le serie sono raggruppate solo nell'interfaccia.
- **Anti doppia prenotazione a livello di database**: indice univoco parziale su (`roomId`, `date`, `timeSlotId`) per `status IN ('ACTIVE','PENDING')`. Il controllo applicativo non basta; la creazione avviene in un'unica transazione.
- **Le lezioni curricolari sono prenotazioni**: `BookingSeries`/`Booking` con `kind = LESSON`, bloccano lo slot come le altre, gestite solo da STAFF/ADMIN. Un'aula con lezione non è mai prenotabile (modello DADA).
- **Prenotazioni per fasce orarie (`TimeSlot`), mai per orari liberi.** Fuso fisso Europe/Rome, nessun calcolo manuale sulle ore (attenzione al cambio ora legale/solare).
- **Annullamenti solo logici** (`status = CANCELLED`), sempre registrati in `AuditLog`.
- **Tre ruoli** `TEACHER` / `STAFF` / `ADMIN`; autorizzazione sempre lato server (ruolo, `bookingPolicy` dell'aula, proprietà della prenotazione).
- **Identità separata dall'utente** (modello `Account` di Auth.js): il login Google arriverà dopo come provider aggiuntivo (SPEC §9), quindi `email` univoca e il login con password disattivabile via `AUTH_PASSWORD_ENABLED`.
- **Le modifiche di configurazione che toccano prenotazioni esistenti** (chiusure, aule disattivate, fasce, import orario) passano sempre da anteprima + annullamento in blocco confermato (SPEC §6.8).

## Convenzioni

- Codice (entità, campi, identificatori) in inglese; interfaccia interamente in italiano, date `gg/mm/aaaa`, settimana da lunedì.
- Route delle pagine in italiano (`/disponibilita`, `/prenotazioni`, `/approvazioni`, `/orario`, `/admin/...`).
- Stato delle aule mai indicato solo dal colore (accessibilità).
