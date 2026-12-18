# Prenotazione aule e laboratori
### I.I.S. «M. Delpozzo» — Cuneo

Applicazione web con cui docenti, segreteria e presidenza vedono **in tempo reale quali aule e laboratori sono liberi**, li **prenotano** per una o più ore (anche ogni settimana) e gestiscono **l'orario delle lezioni**, tutto da computer o da smartphone.

![Disponibilità delle aule, vista a mappa](docs/screenshots/disponibilita-mappa.png)

> Le immagini di questo documento usano i dati di prova (utenti fittizi come Mario Rossi e Laura Bianchi) sulle **84 aule reali** della planimetria DADA 2026/27.

## Indice

1. [Perché serve](#perché-serve)
2. [Chi la usa](#chi-la-usa)
3. [Come funziona](#come-funziona)
4. [Le regole che l'app garantisce](#le-regole-che-lapp-garantisce)
5. [Sicurezza e privacy](#sicurezza-e-privacy)
6. [Stato del progetto](#stato-del-progetto)
7. [Come è fatta](#come-è-fatta)
8. [Installazione](#installazione)
9. [Scelte implementative](#scelte-implementative)

## Perché serve

L'istituto segue il **modello DADA** (Didattiche Per Ambienti Di Apprendimento): le aule sono assegnate alle discipline e le classi si spostano a ogni ora. In questo modello:

- un'aula è libera solo nelle ore in cui l'orario non prevede lezioni, quindi sapere "cosa è libero adesso" senza uno strumento è difficile;
- laboratori e spazi comuni (aula magna, laboratori di chimica, multimediali…) servono a docenti di discipline diverse;
- le prenotazioni su carta o via messaggi creano doppie prenotazioni e non lasciano traccia.

L'applicazione unisce **orario curricolare e prenotazioni in un unico calendario**: un'ora occupata da una lezione non è prenotabile, e il database impedisce che due persone prenotino la stessa aula nella stessa ora.

## Chi la usa

| Ruolo | Chi | Cosa può fare |
|---|---|---|
| **Docente** | tutti i docenti | consultare la disponibilità; prenotare aule e laboratori, anche ogni settimana; vedere e annullare le proprie prenotazioni; ritirare le richieste in attesa |
| **Staff** | preside, vicepresidi, segreteria | tutto ciò che fa il docente, più: prenotare le aule riservate (es. aula magna) e prenotare per conto di un docente; **approvare o rifiutare** le richieste; gestire **l'orario delle lezioni** e l'elenco delle classi; non ha limiti settimanali |
| **Amministratore** | referente informatico | tutto ciò che fa lo staff, più la configurazione: utenti, aule, edifici e discipline, mappa, anno scolastico, fasce orarie, chiusure, limiti; vede tutte le prenotazioni e il registro attività |

Ogni utente entra con il proprio username e password; al primo accesso deve cambiare la password temporanea. In futuro si potrà entrare con l'account Google della scuola (SPEC §9).

## Come funziona

### 1. Disponibilità: cosa è libero, ora per ora

È la pagina principale. Si sceglie il **giorno** e l'**ora** (all'apertura è già selezionata l'ora in corso) e si vede lo stato di ogni aula:

| Stato | Significato |
|---|---|
| **Libera** | si può prenotare (pulsante *Prenota*, oppure *Richiedi* se l'aula richiede approvazione) |
| **Lezione** | c'è una lezione dell'orario: classe, docenti e materia |
| **Occupata** | prenotata da un docente: chi, per quale classe e perché |
| **In attesa** | c'è una richiesta che aspetta l'approvazione: l'ora è già bloccata |
| **Non prenotabile** | aula non prenotabile, oppure scuola chiusa quel giorno |

Lo stato è sempre indicato con **colore, icona e testo**, così resta leggibile anche per chi non distingue i colori. Si può filtrare per edificio, tipo di aula, numero di posti, o vedere solo le aule libere.

Due viste mostrano gli stessi dati:

- **Elenco**: una riga per aula, con posizione, posti, attrezzatura e stato.

  ![Vista elenco](docs/screenshots/disponibilita-elenco.png)

- **Mappa**: si sceglie l'edificio e il piano; ogni aula è un riquadro colorato secondo lo stato. Cliccando un'aula si apre il dettaglio con il pulsante *Prenota*. Il livello **Discipline** colora le aule con i colori DADA delle discipline.

  ![Mappa colorata per disciplina](docs/screenshots/mappa-discipline.png)

Su smartphone le aule diventano schede e il menu si sposta in basso.

<p align="center"><img src="docs/screenshots/smartphone.png" alt="Disponibilità su smartphone" width="300"></p>

### 2. Prenotare

Dal pulsante *Prenota* si apre il modulo con aula, giorno e ora già compilati. Si sceglie:

- **una o più ore consecutive** (es. 3ª e 4ª);
- la **classe** dall'elenco, oppure "Altro" per riunioni, corsi e progetti;
- il **motivo**, che gli altri docenti vedranno.

Spuntando **Ripeti ogni settimana** la prenotazione diventa **ricorrente** fino alla data scelta (di solito l'ultimo giorno di lezione). Prima della conferma l'app mostra un riepilogo: quante date, quante libere, quali **in conflitto** e con chi, quali saltate per **chiusura** (vacanze, festività). Si prenotano solo le date libere.

![Prenotazione ricorrente con riepilogo delle date](docs/screenshots/prenota-ricorrente.png)

Lo staff può anche **prenotare per conto di un docente**.

### 3. Le mie prenotazioni

Ogni docente ritrova qui le proprie prenotazioni **attive e future**, con le serie settimanali raggruppate in un'unica scheda, e lo **storico** (passate, annullate, rifiutate, con il motivo).

![Le mie prenotazioni](docs/screenshots/le-mie-prenotazioni.png)

Si può annullare fino all'inizio dell'ora. Per una serie si sceglie se annullare **solo una data**, **da quella data in poi** o **tutta la serie**. Gli annullamenti non cancellano nulla: la prenotazione resta nello storico come "Annullata" e l'operazione è registrata.

### 4. La settimana di un'aula

Cliccando il nome di un'aula si apre la sua **settimana**: una griglia giorni × ore con lezioni, prenotazioni e richieste in attesa, navigabile settimana per settimana. Sulle ore libere c'è il collegamento *Prenota*.

![Settimana di un'aula](docs/screenshots/settimana-aula.png)

### 5. Approvazioni e limiti

Alcune aule (per esempio un laboratorio che richiede la presenza del tecnico) sono **soggette ad approvazione**: le prenotazioni dei docenti nascono **in attesa** e bloccano comunque l'ora. Lo staff le trova nella pagina **Approvazioni**, con un contatore nel menu, e le **approva** con un clic o le **rifiuta** indicando un motivo che il docente vedrà. Una serie si approva per intero.

![Richieste in attesa](docs/screenshots/approvazioni.png)

- Una richiesta non decisa entro l'inizio dell'ora **scade da sola**.
- Si può fissare un **limite settimanale di ore** per tipo di aula (es. massimo 6 ore di laboratorio a settimana per docente). Chi lo supera non viene bloccato: la sua richiesta passa in approvazione. Staff e amministratori sono esenti.

```mermaid
stateDiagram-v2
    direction LR
    state "In attesa" as InAttesa
    state "Attiva" as Attiva
    state "Rifiutata o scaduta" as Rifiutata
    state "Annullata" as Annullata
    [*] --> Attiva: aula libera
    [*] --> InAttesa: approvazione o limite superato
    InAttesa --> Attiva: approvata
    InAttesa --> Rifiutata: rifiutata o non decisa in tempo
    InAttesa --> Annullata: ritirata dal docente
    Attiva --> Annullata: annullata prima dell'ora
```

### 6. Orario delle lezioni (staff)

Le lezioni curricolari sono il cuore del modello DADA: occupano le aule e le rendono non prenotabili. Lo staff le gestisce in due modi:

- **Editor a griglia**: per ogni aula, la settimana tipo (giorni × ore); si selezionano una o più celle e si assegnano classe, materia e docenti (anche in **compresenza**), oppure si liberano.

  ![Orario di un'aula](docs/screenshots/orario-griglia.png)

- **Importazione da file CSV** dell'orario completo della scuola, una riga per aula, giorno e ora. Gestisce lezioni con **più classi** abbinate (es. fisica) e **più docenti**. L'orario reale 2026/27 (1.652 lezioni settimanali, 145 docenti, 53 classi) è stato convertito dai PDF del software dell'orario e importato così.

  ![Importazione dell'orario](docs/screenshots/orario-import.png)

Ogni modifica vale **da una data in poi**: le settimane passate restano come erano. Se la nuova lezione cade su un'ora già prenotata, l'app mostra prima un'**anteprima** con le prenotazioni in conflitto; alla conferma le annulla in blocco con un motivo, che i docenti vedono nel loro storico.

### 7. Amministrazione

L'area dell'amministratore raccoglie tutta la configurazione, divisa in sezioni:

| Sezione | Cosa si fa |
|---|---|
| **Utenti** | elenco con ricerca; nuovo utente con **password temporanea** generata dall'app (si vede una sola volta, va cambiata al primo accesso); modifica di nome, email, ruolo; disattivazione; **reimpostazione della password**; **import da CSV** di tutti i docenti, con anteprima e file delle password da consegnare |
| **Aule** | elenco filtrabile; nuova aula; per ogni aula nome, codice, tipo, piano, disciplina, posti, attrezzatura, chi può prenotarla, approvazione, aula attiva o prenotabile |
| **Edifici e discipline** | edifici, piani e colori delle discipline usati dalla mappa |
| **Mappa** | posizione e dimensione di ogni aula sulla pianta del piano |
| **Calendario** | date dell'anno scolastico, **giorni di chiusura**, **fasce orarie**, **limiti settimanali** per tipo di aula |
| **Prenotazioni** | tutte le prenotazioni (o le lezioni) per aula, docente, periodo e stato, con annullamento motivato |
| **Registro attività** | chi ha fatto cosa e quando, con filtri per azione, utente e giorno |

![Editor della mappa](docs/screenshots/admin-mappa.png)

**Le modifiche che toccano prenotazioni già fatte non sono mai silenziose.** Se l'amministratore aggiunge una chiusura (es. elezioni) su giorni già prenotati, disattiva un'aula, la rende non prenotabile o riservata allo staff, disattiva una fascia oraria o anticipa la fine dell'anno, l'app mostra prima l'**elenco delle prenotazioni coinvolte**. La modifica si salva solo confermando, con un **motivo** che i docenti ritrovano nel proprio storico ("Annullata — Chiusura: elezioni"). Una fascia oraria già usata non si può cancellare né spostare: si disattiva da una data in poi.

## Le regole che l'app garantisce

- **Mai due prenotazioni sulla stessa aula e ora.** Il controllo non è solo nell'interfaccia: un vincolo del database rifiuta la seconda anche se due persone confermano nello stesso istante.
- **Le lezioni hanno la precedenza**: un'aula con lezione non è prenotabile.
- Si prenota **per ore scolastiche** (le 8 fasce dell'orario 2026/27, dalle 8:00 alle 15:35), mai per orari liberi.
- Niente prenotazioni **nel passato**, in un'ora **già iniziata**, nei **giorni di chiusura** o oltre la fine dell'anno scolastico; le prenotazioni singole si fanno fino a **60 giorni** avanti.
- Le aule **riservate** (aula magna) sono prenotabili solo da staff e amministratori.
- **Nessuna cancellazione fisica**: annullamenti e rifiuti restano nello storico, con chi li ha fatti e perché, e sono registrati nel **registro attività**.
- Date e orari seguono sempre il fuso di Roma, compreso il passaggio tra ora legale e solare.

## Sicurezza e privacy

- Password conservate solo come **hash Argon2id**; cambio obbligatorio al primo accesso; **blocco temporaneo** dopo 5 tentativi falliti.
- Sessione che scade dopo 8 ore di inattività; ruolo e stato dell'utente riletti a **ogni richiesta**, quindi disattivare un utente ha effetto immediato.
- Ogni pagina e ogni operazione verificano i permessi **sul server**, non solo nascondendo i pulsanti.
- Intestazioni di sicurezza (Content-Security-Policy) e nessuna risorsa caricata da servizi esterni: anche il carattere tipografico è servito dall'app.
- Chi occupa un'aula e perché è visibile a tutti gli utenti autenticati: è una scelta voluta, da segnalare al DPO della scuola.
- I dati reali (orario, nomi dei docenti, password temporanee) stanno nella cartella `dati/`, **esclusa dal repository**.

## Stato del progetto

| Fase | Contenuto | Stato |
|---|---|---|
| 1 | Base: progetto, schema dati, login, ruoli, aule reali | ✅ |
| 1b | Grafica sobria e istituzionale | ✅ |
| 2 | Prenotazioni singole, le mie prenotazioni, annullamento | ✅ |
| 3 | Prenotazioni ricorrenti e annullamenti parziali | ✅ |
| 4 | Orario curricolare, import CSV, classi; orario reale 2026/27 | ✅ |
| 5 | Approvazioni, scadenza delle richieste, limite settimanale | ✅ |
| 6 | Mappa, settimana dell'aula, editor di posizionamento | ✅ |
| 7 | Amministrazione: utenti, aule, edifici, calendario, prenotazioni, registro attività | ✅ |
| 8 | Rifinitura: export calendario (.ics), Docker, HTTPS, backup | da fare |
| 9 | Accesso con Google | futura |

La versione minima prevista dalla specifica (**MVP, fasi 1–7**) è completa. La specifica completa è in [`SPEC.md`](SPEC.md).

**Qualità.** 171 test automatici unitari e di integrazione (regole di prenotazione, ricorrenze, conflitti, approvazioni, limiti, orario, amministrazione, sicurezza del login) e 22 test end-to-end che usano l'app in un browser vero come farebbe un utente.

## Come è fatta

| Parte | Tecnologia |
|---|---|
| Applicazione web | [Next.js 16](https://nextjs.org) (React, TypeScript), pagine generate dal server |
| Database | SQLite in sviluppo, PostgreSQL previsto in produzione; accesso con [Prisma 7](https://www.prisma.io) |
| Accesso | [Auth.js](https://authjs.dev) (username e password; Google in futuro) |
| Grafica | Tailwind CSS 4, componenti propri, carattere Public Sans |
| Test | Vitest (logica e database), Playwright (browser) |

La logica delle prenotazioni (conflitti, ricorrenze, chiusure, approvazioni, limiti) è scritta come **funzioni pure** in `lib/booking`, separate da database e interfaccia: è la parte più testata. Le operazioni sul database avvengono in **transazioni** in `lib/server`.

```
app/(auth)/          accesso e cambio password
app/(app)/           area riservata: disponibilità, prenota, prenotazioni, aule/[id],
                     approvazioni, orario (griglia, import, classi),
                     admin (utenti, aule, edifici, mappa, calendario, prenotazioni, registro)
components/          componenti dell'interfaccia (pulsanti, campi, stati, mappa)
lib/booking/         regole delle prenotazioni: funzioni pure e testabili
lib/server/          operazioni e letture sul database
lib/auth/            password, limiti di accesso, permessi, utente corrente
lib/map.ts           geometria della mappa
prisma/              schema del database, migrazioni, dati iniziali (aule reali)
scripts/             strumenti da riga di comando (import utenti)
tests/               test unitari, di integrazione ed end-to-end
docs/screenshots/    immagini di questo documento
```

# Installazione

## Requisiti

- Node.js 24 o superiore
- npm

Docker con PostgreSQL arriverà nella fase 8. Per ora lo sviluppo usa SQLite e non richiede altro.

## Installazione e avvio (sviluppo)

```bash
npm install                 # installa le dipendenze e genera il client Prisma
cp .env.example .env        # poi impostare AUTH_SECRET (openssl rand -base64 33)
npm run db:migrate          # crea il database SQLite in prisma/dev.db
npm run db:seed             # carica i dati di esempio e stampa le credenziali dell'admin
npm run dev                 # http://localhost:3000
```

## Credenziali di seed

| Utente | Ruolo | Password |
|---|---|---|
| `admin` | Amministratore | Temporanea, stampata in console dal seed (oppure `SEED_ADMIN_PASSWORD`). Va cambiata al primo accesso. |
| `staff` | Staff | `prova-delpozzo` (oppure `SEED_DEMO_PASSWORD`) |
| `m.rossi`, `l.bianchi`, `g.verdi` | Docente | `prova-delpozzo` (oppure `SEED_DEMO_PASSWORD`) |

Il seed è idempotente: se rieseguito non duplica i dati e non cambia le password esistenti.
Per ripartire da zero: `npm run db:reset && npm run db:seed`.
Gli utenti di prova non vanno creati in produzione: `SEED_DEMO_USERS=false`.

## Variabili d'ambiente

| Variabile | Obbligatoria | Descrizione |
|---|---|---|
| `DATABASE_URL` | sì | Connessione al database. In sviluppo `file:./prisma/dev.db`. |
| `AUTH_SECRET` | sì | Segreto per firmare la sessione. Si genera con `openssl rand -base64 33`. |
| `SEED_ADMIN_PASSWORD` | no | Password iniziale dell'admin creata dal seed. |
| `SEED_DEMO_PASSWORD` | no | Password degli utenti di prova. |
| `SEED_DEMO_USERS` | no | `false` per non creare gli utenti di prova. |

## Caricare i dati reali della scuola

I file con i dati reali non sono nel repository: vanno messi nella cartella `dati/`, che git ignora.

```bash
npm run import:utenti -- dati/docenti.csv   # crea gli account dei docenti
                                            # password temporanee in dati/docenti-password.csv
```

Poi, entrando come staff: **Orario lezioni › Importa CSV** e caricare `dati/orario.csv`. L'anteprima mostra cosa verrà creato e le eventuali prenotazioni in conflitto prima di confermare.

---

# Per gli sviluppatori

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm run dev` | Server di sviluppo |
| `npm run build` / `npm start` | Build e avvio di produzione |
| `npm run typecheck` | Genera i tipi delle route e controlla TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Test unitari e di integrazione (Vitest) |
| `npx vitest run tests/unit/permissions.test.ts` | Un singolo file di test |
| `npx vitest run -t "aula magna"` | I test il cui nome contiene il testo indicato |
| `npm run test:e2e` | Test end-to-end (Playwright). La prima volta serve `npx playwright install chromium` |
| `npm run db:migrate` | Crea o applica le migrazioni in sviluppo |
| `npm run db:seed` | Carica i dati di esempio |
| `npm run db:reset` | Cancella e ricrea il database (poi rieseguire il seed) |
| `npm run db:studio` | Interfaccia grafica sul database |
| `npm run import:utenti -- dati/docenti.csv` | Crea gli utenti da un CSV `username;nome;email;ruolo` (vedi sotto) |

Per i test E2E, Playwright ricrea da zero un database separato (`prisma/e2e.db`) e avvia l'app sulla porta 3200, quindi non tocca i dati di sviluppo.

## Scelte implementative

Punti in cui la specifica non diceva nulla, o in cui è servita una decisione tecnica.

- **Versioni.** Next.js 16 (App Router), Prisma 7, Auth.js v5. Auth.js v5 è ancora in beta, ma è la versione che supporta l'App Router: è fissata a una versione esatta (`5.0.0-beta.32`).
- **Next.js 16: Cache Components disattivato.** Lo scheletro di Next 16 attiva `cacheComponents`, che richiede `<Suspense>` attorno a ogni lettura della sessione. Quasi tutte le pagine dell'app dipendono dall'utente, quindi il rendering è sempre per richiesta: la funzione è disattivata per semplicità.
- **Il middleware si chiama `proxy.ts`.** In Next 16 il middleware è stato rinominato "proxy". Qui imposta la CSP con un nonce per ogni richiesta, rinnova il cookie di sessione e rimanda al login chi non è autenticato. **Non è il controllo di autorizzazione**: ogni pagina e ogni Server Action verifica ruolo e proprietà lato server tramite `lib/auth/session.ts` (`requireUser`, `requireRole`).
- **Date come stringhe.** Le date di calendario (prenotazioni, chiusure, anno scolastico) sono stringhe `YYYY-MM-DD` riferite all'ora di Roma, e gli orari delle fasce sono `HH:mm`. Così si evitano gli slittamenti di fuso e di ora legale tipici dei `DateTime` a mezzanotte, e l'indice univoco lavora su valori esatti. `DateTime` (in UTC) è usato solo per gli istanti, come `createdAt` e `cancelledAt`.
- **Anti doppia prenotazione nello schema.** L'indice univoco parziale su `(roomId, date, timeSlotId)` per le righe `ACTIVE` e `PENDING` è dichiarato in `schema.prisma`, grazie alla funzione in anteprima `partialIndexes` di Prisma 7. In questo modo le migrazioni future non lo eliminano. È verificato da `tests/integration/booking-unique-index.test.ts`, che include il caso delle richieste contemporanee.
- **Sessione.** La sessione è un JWT, l'unica strategia che Auth.js consente con il provider Credentials. Il token contiene solo l'id dell'utente: ruolo, stato attivo e obbligo di cambio password si rileggono dal database a ogni richiesta. Disattivare un utente o cambiargli ruolo ha quindi effetto immediato. La scadenza per inattività è di 8 ore e il cookie viene rinnovato a ogni richiesta.
- **Rate limiting.** I tentativi di login sono salvati in una tabella `LoginAttempt` (non prevista dalla spec), in modo che il limite resti valido anche dopo un riavvio. Con 5 tentativi falliti in 15 minuti per username, o per IP, l'accesso viene bloccato temporaneamente. L'IP viene letto da `X-Forwarded-For`, impostato dal reverse proxy. Se l'IP non è noto, il limite si applica solo per username.
- **Approvazione delle prenotazioni singole.** Oltre a `BookingSeries`, anche `Booking` ha i campi `approvedById`, `approvedAt` e `rejectionReason`, così si possono approvare anche le prenotazioni singole.
- **Liste.** `TimeSlot.daysOfWeek`, `Room.equipment` e `AuditLog.details` sono campi JSON. Le fasce di una serie usano una relazione molti-a-molti con `TimeSlot`.
- **Seed.** Contiene le 84 aule reali della planimetria DADA 2026/27, con disciplina, codice e posizione approssimativa sulla mappa. Capienza e attrezzature sono valori plausibili da correggere. Le date di chiusura sono di esempio, da allineare al calendario regionale. Con gli utenti di prova crea anche alcune prenotazioni nei tre giorni di scuola successivi (comprese due lezioni e una richiesta in attesa), solo se il database non ne contiene ancora. Crea inoltre un piccolo orario curricolare (lezioni settimanali per tutto l'anno in 01SI, 02SI e 12SI) e una serie settimanale di esempio (Laura Bianchi, fino all'ultimo giorno di lezione).
- **Grafica.** Lo stile "sobrio e istituzionale" delle bozze approvate è definito con i token di `app/globals.css` (`@theme` di Tailwind 4: blu dell'istituto, neutri, colori degli stati) e con i componenti di `components/ui.tsx`, `status-badge.tsx` e `icons.tsx`. Il carattere Public Sans è servito dall'app stessa tramite `next/font`: nessuna richiesta a Google dal browser. Lo stato delle aule è sempre indicato con colore, icona e testo.
- **Raggruppamento delle prenotazioni (`batchId`).** Le ore prenotate con un'unica richiesta (es. 3ª e 4ª) sono righe `Booking` distinte con lo stesso `batchId`, campo non previsto dalla spec. Nell'interfaccia appaiono come un'unica prenotazione e si annullano insieme. Se una parte è già iniziata, si annullano solo le ore successive.
- **Prenotazione singola.** Le ore devono essere consecutive nella giornata (l'intervallo tra 3ª e 4ª non le separa). La finestra di 60 giorni conta i giorni di calendario a partire da oggi. Per oggi non si possono scegliere ore già iniziate. Classe obbligatoria, oppure "Altro / nessuna classe" con descrizione facoltativa. Motivo obbligatorio e visibile agli altri docenti.
- **Annullamento.** Il proprietario annulla senza motivo. Staff e admin possono annullare le prenotazioni altrui solo indicando un motivo, che il docente vede nello storico. L'amministratore lo fa da Amministrazione › Prenotazioni, un'ora alla volta.
- **Prenotazioni ricorrenti.** "Ripeti ogni settimana" ripete la data scelta fino alla data di fine (predefinita: ultimo giorno di lezione; massima: fine anno scolastico). La prima data segue le regole della singola, ma la finestra dei 60 giorni non vale per le ripetizioni. Prima della conferma il riepilogo mostra le occorrenze, quelle libere, i conflitti (con chi occupa l'aula) e le date saltate per chiusura. Basta una fascia occupata perché l'intera data sia in conflitto. Si creano solo le date libere. L'occupazione viene riletta nella transazione: se nel frattempo qualcuno occupa un'altra data, anche quella viene saltata.
- **Righe delle serie.** Ogni data di una serie ha il proprio `batchId`: nello storico un'occorrenza appare come una prenotazione normale ("parte di una serie"). Nelle prenotazioni attive, invece, la serie è una scheda unica con l'elenco delle date.
- **Annullamento delle serie.** "Annulla questa" annulla una sola data. "Da qui in poi" annulla le date successive e porta la fine della serie al giorno prima. "Annulla la serie" annulla le date future e segna la serie come annullata; le date passate restano nello storico.
- **Form di prenotazione.** È inviato via JavaScript (`startTransition`) invece che con `<form action>`: React azzererebbe il form dopo ogni risposta, compresi i campi controllati, mentre il riepilogo della ricorrente va confermato con gli stessi dati.
- **Lezioni curricolari.** Ogni lezione è una `BookingSeries` di tipo `LESSON` con una sola fascia (aula + giorno + fascia), dalla data di validità all'ultimo giorno di lezione, con le righe `Booking` già create per ogni data (chiusure saltate). Una cella per serie rende semplice sostituire o liberare singole ore.
- **Modifiche dell'orario.** Editor a griglia e import CSV usano la stessa operazione: "sostituisci queste celle (o tutto l'orario) dal giorno X". Le lezioni in corso finiscono il giorno prima, quelle che non erano ancora iniziate vengono annullate, le date passate restano. Si può modificare solo da domani in poi. L'anteprima mostra lezioni create e sostituite, classi nuove e prenotazioni in conflitto. Queste vengono annullate in blocco con un motivo obbligatorio, visibile ai docenti (SPEC §6.8).
- **Import CSV.** Colonne `aula;giorno;fascia;classe;docente;materia`, con la materia facoltativa. Separatore `;` (accettati anche tabulazione e virgola). Giorno come `lun`…`ven` o nome completo, fascia come numero o etichetta, docente come username o email. Formati particolari:
  - classi abbinate separate da `+`;
  - docenti in compresenza separati da `,`;
  - classe vuota per attività senza classe;
  - più righe sulla stessa aula, giorno e fascia vengono unite. Se anche una sola riga è in errore l'import non viene eseguito: si correggono le righe indicate e si riprova. Importare solo una parte dell'orario lo sostituirebbe con un orario incompleto.
- **Lezioni abbinate e in compresenza.** In una cella di lezione:
  - **Docenti.** Il primo docente è il titolare (`ownerId`), gli altri stanno in `BookingSeries.coTeachers` e compaiono in disponibilità e nell'orario.
  - **Classi.** Con una sola classe si usa `classId`. Con le classi abbinate (es. fisica, "1A INF + 1A ROB") i nomi vanno in `classNote`, perché il modello ha una sola classe per prenotazione.
  - **Materia.** Va in `purpose`.
- **Orario reale.** Le fasce del seed sono quelle dell'orario 2026/27: 8 ore, con intervallo 10:40–10:55 e pausa pranzo 13:35–13:55. L'orario della scuola (esportato in PDF dal software dell'orario) è stato convertito nei file `dati/docenti.csv` e `dati/orario.csv`. La cartella `dati/` è esclusa da git perché contiene nomi di persone. Si caricano con `npm run import:utenti -- dati/docenti.csv` e poi da Orario › Importa CSV. Le palestre (non presenti tra le aule), il ricevimento genitori e le ore a disposizione non sono lezioni in aula e non vengono importati.
- **Utenti da CSV da riga di comando.** Alternativa all'import dall'area admin, comoda al primo avvio: `npm run import:utenti` salta gli username già presenti e richiede il cambio password al primo accesso. Le password temporanee generate finiscono in `<file>-password.csv`, accanto al CSV (anche questo in `dati/`, mai in git). Con `--password X` tutti ricevono la stessa password: va usato solo in sviluppo.
- **Classi.** Le gestiscono staff e admin dalla sezione Orario (`/orario/classi`): aggiunta e disattivazione. I nomi sono normalizzati in maiuscolo con spazi singoli ("4a  inf" → "4A INF"). Dall'editor a griglia si può scrivere una classe nuova, che viene creata alla conferma.
- **Approvazioni.** La pagina "Richieste in attesa" (`/approvazioni`) mostra una scheda per richiesta: una serie intera, oppure le ore prenotate insieme. Si approva o si rifiuta tutto il gruppo, e il rifiuto chiede un motivo, visibile al docente nello storico. Accanto alla voce del menu c'è il numero di richieste in attesa.
- **Scadenza delle richieste.** È calcolata alla lettura, senza job periodici: la verifica parte quando si aprono Disponibilità, Le mie prenotazioni e Approvazioni, e prima di ogni decisione. Le ore in attesa già iniziate diventano `REJECTED` con il motivo "Scaduta". Una serie decade quando non le resta nessuna data in attesa.
- **Limite settimanale.** La settimana va da lunedì a domenica. Contano le ore (righe `Booking` di tipo `BOOKING`, quindi non le lezioni) attive e in attesa del docente, nelle aule dello stesso tipo. Raggiungere il limite è ammesso, superarlo manda la richiesta in approvazione. In una ricorrente basta una settimana oltre il limite perché tutta la serie vada in approvazione. Il controllo avviene nella stessa transazione della scrittura. L'esenzione dipende da chi prenota: staff e admin sono esenti anche quando prenotano per conto di un docente. I limiti si configurano da Amministrazione › Calendario (vuoto = nessun limite).
- **Mappa.** I riquadri sono elementi HTML posizionati, non un SVG: sono link veri, raggiungibili da tastiera, e ognuno ha un nome accessibile completo (codice, nome, stato, occupante). Una cella della griglia misura 30 px; i piani larghi scorrono in orizzontale. Edificio, piano, aula selezionata e livello (stato o discipline) stanno nell'URL, quindi la pagina funziona anche senza JavaScript e si può condividere un link. Con i filtri attivi le aule che non corrispondono vengono attenuate, non nascoste: una pianta con dei buchi sarebbe difficile da leggere. Nel livello discipline il colore di ogni riquadro è accompagnato dal nome della disciplina (nel riquadro, nella legenda e nel nome accessibile).
- **Vista settimanale dell'aula** (`/aule/[id]?settimana=AAAA-MM-GG`). Mostra la settimana scolastica, da lunedì a venerdì, con lezioni, prenotazioni e richieste in attesa. Le ore libere e future hanno un link "Prenota" che porta al modulo con data e ora già compilate. Si apre dal nome dell'aula nell'elenco e dal dettaglio sulla mappa.
- **Editor della mappa** (`/admin/mappa`, solo admin). Il posizionamento si fa inserendo le coordinate in un modulo (SPEC §6.1: "trascinamento oppure coordinate"): è più semplice e accessibile del trascinamento. Il server rifiuta le aule fuori griglia e quelle sovrapposte, mentre due aule che si toccano sul bordo sono ammesse. La griglia del piano non può diventare più piccola delle aule già posizionate. Ogni modifica finisce nel registro attività.
- **Modifiche di configurazione con prenotazioni esistenti (SPEC §6.8).** Un unico meccanismo (`lib/server/config-change.ts`): si calcolano le prenotazioni e lezioni attive o in attesa coinvolte e non ancora iniziate; se ce ne sono e manca la conferma, il server restituisce solo l'anteprima e non salva nulla. Alla conferma (motivo obbligatorio) modifica e annullamento avvengono nella stessa transazione, con l'elenco ricalcolato lì dentro; una serie rimasta senza date attive viene annullata. Quali prenotazioni sono coinvolte:
  - **chiusura**: tutte quelle nei giorni chiusi, lezioni comprese;
  - **aula disattivata**: tutte, lezioni comprese; **resa non prenotabile**: le prenotazioni ma non le lezioni (un'aula può ospitare lezioni senza essere prenotabile); **riservata allo staff**: quelle inserite da docenti;
  - **fascia disattivata dal giorno X**: quelle della fascia da X in poi (la fascia riceve `validUntil` = X − 1);
  - **fine anno anticipata**: quelle oltre la nuova data. Le altre date dell'anno non toccano prenotazioni esistenti.
  Attivare l'approvazione su un'aula non tocca le prenotazioni già confermate; toglierla non approva automaticamente le richieste in attesa.
- **Fasce orarie.** Il nome si cambia sempre; orari e giorni solo se la fascia non ha prenotazioni o lezioni da oggi in poi, altrimenti si disattiva da una data e se ne crea una nuova. Una fascia nuova non può sovrapporsi a una attiva negli stessi giorni e va in coda all'ordine. Si elimina solo una fascia mai usata.
- **Chiusure eliminate.** Eliminare una chiusura riapre i giorni alle prenotazioni, ma le lezioni annullate dalla chiusura non vengono ricreate: si ripristinano reimportando l'orario da quella data.
- **Utenti dall'area admin.** Le password temporanee sono generate dal server e mostrate una sola volta (per l'import: un file CSV da scaricare subito). Il reset della password azzera anche i tentativi falliti, così l'utente può entrare subito. L'admin non può togliersi il ruolo né disattivarsi, e deve restare almeno un amministratore attivo. Un utente disattivato non entra più, ma le sue prenotazioni restano finché non vengono annullate.
- **Aule dall'area admin.** Il codice è normalizzato in maiuscolo ed è unico. Cambiando piano, la posizione sulla mappa viene azzerata. Si eliminano solo edifici senza piani, piani senza aule e discipline non assegnate; le aule non si eliminano, si disattivano. L'import CSV delle aule previsto da SPEC §6.7 non è stato realizzato: le 84 aule reali sono già nel seed e le poche aggiunte si fanno dal modulo.
- **Tutte le prenotazioni.** Elenco di 100 righe per pagina, una riga per ora; le lezioni dell'orario si vedono a parte (sono più di 1.600 a settimana).
- **Codice server.** Le regole pure stanno in `lib/booking` (nessun accesso al DB). Le operazioni e le letture che usano Prisma stanno in `lib/server` (`booking-service.ts`, `series-service.ts`, `timetable-service.ts` e le relative letture).
- **Test end-to-end.** Playwright avvia un proprio server sulla porta 3200, con cartella di build `.next-e2e` (variabile `NEXT_DIST_DIR`) e database `prisma/e2e.db`. Può quindi girare mentre `npm run dev` è attivo.
- **SQLite e PostgreSQL.** Per ora lo schema usa solo SQLite. Il passaggio a PostgreSQL per la produzione (fase 8) richiederà un secondo `provider` e un adapter dedicato: il codice applicativo non contiene SQL specifico del database.
- **Avviso di sicurezza noto.** `npm audit` segnala una vulnerabilità (ReDoS nella libreria `effect`) nella CLI di Prisma, che è uno strumento di sviluppo e non fa parte dell'app in esecuzione. Va rivalutata quando uscirà Prisma 8 stabile.
