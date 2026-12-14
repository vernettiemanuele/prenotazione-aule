# SPEC.md — Prenotazione aule e laboratori

> Specifica funzionale e tecnica per lo sviluppo di un'applicazione web per la prenotazione delle aule e dei laboratori dell'I.I.S. "M. Delpozzo" (Cuneo).
> Questo documento è destinato a Claude Code: va seguito come riferimento principale. Dove la specifica non dice nulla, scegliere la soluzione più semplice e annotarla nel README nella sezione "Scelte implementative".
> Le decisioni prese durante la revisione della specifica sono riassunte nell'Appendice A. La planimetria di riferimento è `references/PLANIMETRIE DADA 2026-2027.pdf`, da cui è ricavato l'elenco aule dell'Appendice B.

---

## 1. Obiettivo

Permettere ai docenti di:

- vedere quali aule e laboratori sono **liberi** e quali **occupati** (da lezioni curricolari o da prenotazioni) in un certo giorno e in una certa ora, sia come **elenco** sia come **mappa** per edificio e piano;
- **prenotare** un'aula per una o più ore, anche in modo **ricorrente** (es. "ogni martedì 3ª e 4ª ora fino a fine anno");
- vedere l'**elenco delle proprie prenotazioni attive** e **annullarle** (singola occorrenza o intera serie).

Lo **staff** (preside, vicepresidi, segreteria) prenota le aule riservate (es. aula magna), approva le richieste sulle aule che lo prevedono e gestisce l'orario curricolare delle aule.
Gli **amministratori** gestiscono aule, edifici, utenti, classi, orario scolastico, orario curricolare e giorni di chiusura.

La scuola adotta il modello **DADA** (aule assegnate per disciplina): le aule sono normalmente occupate dalle lezioni dell'orario curricolare, e **un'aula occupata da una lezione non è mai prenotabile**.

## 2. Fuori ambito (per ora)

- Autenticazione con account Google della scuola (prevista in una fase successiva, vedi §9: l'architettura deve già predisporla).
- Notifiche email, app mobile nativa, integrazione con il registro elettronico.
- Integrazione diretta con il software di composizione dell'orario (non offre export): l'orario curricolare si inserisce a mano o via CSV generico (§6.6).
- Prenotazione di risorse diverse dalle aule (carrelli PC, proiettori portatili…): il modello dati non deve impedirla in futuro, ma non va implementata.
- Storico di più anni scolastici: esiste un solo anno "corrente", configurato tramite date (§6.8).

## 3. Stack tecnologico

| Ambito | Scelta |
|---|---|
| Linguaggio | TypeScript (strict) |
| Framework | Next.js (App Router), rendering lato server dove possibile |
| Database | SQLite in sviluppo, PostgreSQL in produzione, tramite **Prisma** |
| Autenticazione | **Auth.js (NextAuth)** con provider *Credentials* (username + password); il provider Google si aggiungerà in seguito senza riscrivere il resto |
| Hash password | argon2id (in alternativa bcrypt con cost ≥ 12) |
| Validazione | Zod, sia lato client sia lato server |
| UI | Tailwind CSS; componenti semplici e accessibili, interfaccia **in italiano** |
| Date e fusi | Fuso orario fisso **Europe/Rome**; usare una libreria date (date-fns + date-fns-tz) e non fare calcoli manuali sulle ore |
| Test | Vitest per la logica (conflitti, ricorrenze, approvazioni, limiti), Playwright per i flussi principali |
| Avvio | `docker compose up` deve avviare app + PostgreSQL + reverse proxy con HTTPS automatico (es. Caddy); in alternativa `npm run dev` con SQLite |

## 4. Ruoli

| Ruolo | Permessi |
|---|---|
| **Docente** (`TEACHER`) | Consulta disponibilità e mappa; crea, vede e annulla **le proprie** prenotazioni (singole e ricorrenti) sulle aule con politica "tutti"; cambia la propria password. Vede (non modifica) le lezioni curricolari. |
| **Staff** (`STAFF`) — preside, vicepresidi, segreteria | Tutto ciò che fa il docente, più: prenota le aule riservate (politica "solo staff e admin"); **approva o rifiuta** le richieste in attesa; può **prenotare a nome di un docente**; gestisce l'**orario curricolare** (lezioni); è esente dai limiti settimanali. |
| **Admin** (`ADMIN`) | Tutto ciò che fa lo staff, più: gestione edifici, aule, utenti, classi, fasce orarie, impostazioni, giorni di chiusura; vede e annulla **qualsiasi** prenotazione; consulta il registro attività. |

Non esiste registrazione autonoma: gli utenti vengono creati dall'admin (singolarmente o via import CSV).

Quando Staff o Admin prenotano a nome di un docente, il proprietario (`ownerId`) è il docente, `createdById` è chi ha inserito; il docente vede la prenotazione tra le sue.

## 5. Modello dati

Nomi delle entità e dei campi in inglese nel codice; etichette in italiano nell'interfaccia.

### User
- `id`, `username` (univoco), `email` (univoca, opzionale per ora ma **necessaria** per il futuro login Google), `displayName`, `role` (`TEACHER` | `STAFF` | `ADMIN`), `passwordHash` (nullable: gli utenti solo-Google non l'avranno), `mustChangePassword` (bool), `active` (bool), `createdAt`, `updatedAt`.

### Building (edificio)
- `id`, `name` ("Edificio Principale", "Edificio Laboratori", "Aule esterne"), `code` (breve, univoco), `order`.

### Floor (piano)
- `id`, `buildingId`, `level` (intero: 0 = piano terra, negativi per i seminterrati, es. −1), `label` ("Seminterrato", "Piano terra", "Primo piano", "Sottotetto"…), `order`, `gridWidth`, `gridHeight` (dimensioni della griglia della mappa), `backgroundImage` (nullable, fase successiva).
- Univoco su (`buildingId`, `level`).

### Discipline (disciplina DADA)
- `id`, `name` ("Matematica", "Inglese", "Chimica"…), `color` (esadecimale, usato in mappa e legenda).

### Room (aula / laboratorio)
- `id`, `name` (es. "Laboratorio INFO 1"), `code` (univoco; si usano i codici della planimetria, es. "67LT"), `type` (`CLASSROOM` | `LAB` | `GYM` | `MEETING_ROOM` | `OTHER`), `floorId` (che implica l'edificio), `disciplineId` (nullable), `capacity`, `equipment` (lista di tag: "LIM", "30 PC", "proiettore"…), `bookable` (bool), `active` (bool), `notes`.
- `bookingPolicy`: `ALL` (prenotabile da tutti) | `STAFF_ONLY` (solo staff e admin; es. aula magna).
- `requiresApproval` (bool): le prenotazioni nascono `PENDING` e vanno approvate da staff o admin.
- Posizione sulla mappa: `mapX`, `mapY`, `mapWidth`, `mapHeight` (in unità della griglia del piano, nullable finché l'aula non è posizionata).

### TimeSlot (fascia oraria / "ora" scolastica)
- `id`, `label` ("1ª ora"), `order`, `startTime` ("08:00"), `endTime` ("08:55"), `daysOfWeek` (lun–ven di default; il sabato è supportato ma non usato), `validFrom`, `validUntil` (nullable).
- Configurabile dall'admin. Le prenotazioni si fanno **per fasce**, non per orari liberi.
- Fasce **consecutive** = adiacenti per `order` (anche se tra le due c'è l'intervallo).
- Una fascia che ha prenotazioni o lezioni future **non può essere eliminata né cambiare orario**: si può solo disattivare da una data in poi (`validUntil`), con la procedura di §6.8.

### Settings (impostazioni, riga singola)
- `schoolYearStart` (default 14/09/2026), `lastLessonDay` (default 09/06/2027: data di fine predefinita delle ricorrenze e dell'orario curricolare), `schoolYearEnd` (default 31/08/2027: limite massimo per qualsiasi prenotazione), `singleBookingWindowDays` (default 60).

### WeeklyLimit (limite settimanale per docente)
- `id`, `roomType`, `maxHoursPerWeek` (nullable = nessun limite). Di default nessun limite attivo.

### SchoolClass (classe)
- `id`, `name` (univoco, es. "4A INF"), `track` (indirizzo, opzionale), `year` (opzionale), `active` (bool).
- Gestita dall'admin; creata automaticamente dall'import dell'orario curricolare se non esiste.

### ClosureDay (giorni di chiusura)
- `id`, `startDate`, `endDate` (uguali per un giorno singolo), `reason` ("Vacanze di Natale").
- Nessuna prenotazione può cadere in un giorno di chiusura; le ricorrenze li saltano automaticamente.

### BookingSeries (prenotazione ricorrente o lezione curricolare)
- `id`, `kind` (`BOOKING` | `LESSON`), `roomId`, `ownerId`, `createdById`, `weekday`, `timeSlotIds` (una o più fasce consecutive), `startDate`, `endDate`, `frequency` (`WEEKLY`; lasciare spazio a `BIWEEKLY`), `classId` (nullable), `classNote` (testo libero se "Altro / nessuna classe"), `purpose` (testo breve), `status` (`PENDING` | `ACTIVE` | `REJECTED` | `CANCELLED`), `approvedById`, `approvedAt`, `rejectionReason`, `createdAt`.
- `kind = LESSON`: orario curricolare; creabile/modificabile solo da staff e admin; `ownerId` è il docente della lezione; non annullabile dal docente; non soggetta ad approvazione né a limiti.

### Booking (singola occorrenza)
- `id`, `kind` (`BOOKING` | `LESSON`), `roomId`, `timeSlotId`, `date`, `ownerId`, `createdById`, `seriesId` (nullable), `classId`, `classNote`, `purpose`, `status` (`PENDING` | `ACTIVE` | `REJECTED` | `CANCELLED`), `cancelledAt`, `cancelledById`, `cancellationReason`, `createdAt`.
- **Una riga per ogni combinazione aula + data + fascia.** Una prenotazione di 3ª e 4ª ora genera due righe (raggruppate nell'interfaccia).
- **Vincolo di unicità a livello di database** su (`roomId`, `date`, `timeSlotId`) limitato alle righe con `status IN ('ACTIVE', 'PENDING')` (indice parziale in PostgreSQL; in SQLite indice parziale o controllo in transazione). Questo è il meccanismo che impedisce le doppie prenotazioni anche con richieste contemporanee: non basta il controllo applicativo. Una richiesta `PENDING` **occupa lo slot**.

### AuditLog
- `id`, `userId`, `action` (`BOOKING_CREATED`, `BOOKING_CANCELLED`, `BOOKING_APPROVED`, `BOOKING_REJECTED`, `SERIES_CREATED`, `LESSONS_IMPORTED`, `ROOM_UPDATED`, `CLOSURE_CREATED`, `USER_CREATED`, `LOGIN_FAILED`…), `entityType`, `entityId`, `details` (JSON), `createdAt`.

## 6. Funzionalità

### 6.1 Disponibilità (pagina principale dopo il login)

- Selettori in alto: **data** (default oggi) e **fascia oraria** (default la fascia corrente o la prossima).
- Filtri: edificio, piano, tipo di aula, disciplina, attrezzatura, capienza minima, "solo libere".
- Stati di un'aula in una fascia, sempre con **colore + icona + testo**:
  - **Libera** (verde) con pulsante "Prenota" (o "Richiedi" se l'aula richiede approvazione; nascosto se l'aula è riservata allo staff e l'utente è docente);
  - **Lezione** (orario curricolare): docente e classe;
  - **Occupata** (prenotazione attiva): docente, classe e motivo;
  - **In attesa di approvazione**: docente e classe, stile distinto;
  - **Non prenotabile** (grigio).
- Docente, classe e motivo sono visibili a **tutti gli utenti autenticati** (scelta consapevole, da segnalare al DPO: vedi §9).
- Due viste commutabili, che mostrano gli stessi dati:
  - **Elenco**: una riga per aula con codice, nome, edificio/piano, tipo, disciplina, capienza, attrezzatura e stato.
  - **Mappa**: selettore **edificio** e poi tab per **piano** ("Seminterrato / Piano terra / …"). Ogni aula è un rettangolo colorato secondo lo stato; al clic si apre un pannello con i dettagli e il pulsante "Prenota". La legenda delle discipline (colori DADA) è disponibile come livello alternativo.
- **Vista settimanale di un'aula**: griglia giorni × fasce che mostra lezioni, prenotazioni e richieste in attesa della settimana, con navigazione settimana precedente/successiva. Si apre dal dettaglio dell'aula.

#### Mappa: implementazione
- Fase 1: mappa **schematica** generata dai campi `mapX/mapY/mapWidth/mapHeight` su una griglia SVG per piano, senza immagini. Le posizioni del seed seguono a grandi linee la planimetria di riferimento.
- L'admin posiziona le aule con un editor semplice (trascinamento sulla griglia, oppure inserimento delle coordinate in un form).
- Campo opzionale `Floor.backgroundImage` per caricare la pianta di ogni piano (fase successiva).

### 6.2 Nuova prenotazione

Form (o pannello laterale) con:
- aula (precompilata se si arriva dalla mappa o dall'elenco);
- data;
- una o più fasce **consecutive**;
- **classe** scelta dall'elenco `SchoolClass` (con ricerca), oppure "Altro / nessuna classe" con testo libero (riunioni, corsi, progetti);
- motivo (testo breve), con l'avviso "Il motivo sarà visibile agli altri docenti";
- solo per staff e admin: **"Prenota per conto di"** (selezione del docente);
- opzione **"Ripeti ogni settimana"** che mostra: giorno (dedotto dalla data), data di fine (default: `lastLessonDay`).

Regole:
- non si prenota nel passato (né una fascia già iniziata oggi);
- prenotazioni singole: al massimo `singleBookingWindowDays` giorni avanti (default 60); ricorrenti: fino a `lastLessonDay` di default, mai oltre `schoolYearEnd`; nessuna prenotazione oltre `schoolYearEnd`;
- non si prenota in giorni di chiusura, su aule con `bookable = false` o `active = false`, né su slot occupati da lezioni;
- aule `STAFF_ONLY`: rifiuto (403) se l'utente è docente;
- aule con `requiresApproval`: la prenotazione nasce `PENDING`;
- **limite settimanale**: se il docente supera `maxHoursPerWeek` per il tipo di aula (contando `ACTIVE` e `PENDING`, per ricorrenti ogni settimana della serie), la prenotazione **non viene rifiutata ma nasce `PENDING`** con il messaggio "Superato il limite settimanale: la richiesta va approvata". Staff e admin sono esenti;
- la creazione avviene in **un'unica transazione**.

**Conflitti nelle ricorrenze**: prima di confermare, il sistema calcola tutte le occorrenze e mostra un riepilogo: "18 occorrenze, 16 libere, 2 in conflitto" con l'elenco delle date in conflitto e chi le occupa (lezione, prenotazione o richiesta in attesa). L'utente sceglie se **creare solo quelle libere** oppure annullare. Le date saltate per chiusura vanno elencate a parte, senza contarle come conflitti.

**Prenotazione singola in conflitto** (es. qualcuno ha prenotato un attimo prima): messaggio chiaro, nessuna prenotazione parziale creata.

### 6.3 Le mie prenotazioni

- Elenco delle prenotazioni **attive, in attesa e future** dell'utente, ordinate per data, con le occorrenze della stessa serie raggruppate ("Lab. INFO 1 — ogni martedì, 3ª–4ª ora, fino al 9/6/2027 — 4A INF"). Le richieste in attesa sono evidenziate.
- Filtri: aula, periodo, singole/ricorrenti; scheda separata per lo storico (passate, annullate, rifiutate, con il motivo di annullamento/rifiuto).
- Le ore di lezione curricolare del docente compaiono nella sua vista settimanale ma non in questo elenco.
- Esportazione delle proprie prenotazioni in **.ics**, senza promemoria/allarmi.

### 6.4 Annullamento

- Prenotazione singola: pulsante "Annulla" con conferma.
- Occorrenza di una serie: tre scelte
  1. **solo questa occorrenza**;
  2. **questa e le successive** (la serie viene chiusa alla data precedente);
  3. **tutta la serie** (solo le occorrenze future; le passate restano nello storico).
- Si può annullare fino all'inizio della fascia. Le prenotazioni passate non si modificano.
- Il docente può ritirare anche le proprie richieste `PENDING`.
- L'annullamento è logico (`status = CANCELLED`), mai una cancellazione fisica della riga, e viene registrato nell'AuditLog.
- Staff e admin possono annullare prenotazioni altrui indicando un motivo, che resta visibile al proprietario nello storico.
- Le lezioni curricolari (`kind = LESSON`) si annullano/modificano solo da staff e admin.

### 6.5 Approvazioni

- Pagina "Richieste in attesa" per staff e admin, con contatore nel menu (le email sono fuori ambito).
- Si approva o si rifiuta l'**intera serie** (per le ricorrenti) o la singola prenotazione; il rifiuto richiede un motivo, visibile al docente nello storico.
- Approvazione: `PENDING → ACTIVE`; rifiuto: `PENDING → REJECTED` e lo slot si libera.
- Una richiesta non approvata entro l'inizio della fascia **decade** (trattata come rifiutata con motivo "Scaduta"; può essere calcolata alla lettura o da un job periodico).
- Approvazioni e rifiuti vanno nell'AuditLog.

### 6.6 Orario curricolare (lezioni)

- Le lezioni sono `BookingSeries` con `kind = LESSON`, valide di default da `schoolYearStart` a `lastLessonDay`, che **bloccano lo slot** come una prenotazione.
- Gestite solo da staff e admin, in due modi:
  - **editor a griglia per aula**: griglia lun–ven × fasce; si selezionano le celle e si indicano classe e docente;
  - **import CSV** con formato `aula;giorno;fascia;classe;docente` (una riga per ora; `aula` = codice, `giorno` = lun…ven, `fascia` = ordine o etichetta, `docente` = username o email). Righe con aula, fascia o docente non trovati vanno in errore con il numero di riga; le classi inesistenti vengono **create automaticamente**.
- L'import **sostituisce** l'orario curricolare esistente a partire da una data indicata (le lezioni passate restano). Prima di confermare mostra un'anteprima con il numero di lezioni create/rimosse e le **prenotazioni esistenti in conflitto**, che l'admin può annullare in blocco con motivo (come in §6.8).

### 6.7 Amministrazione

- **Edifici e piani**: crea/modifica, etichette dei piani, dimensioni della griglia.
- **Aule**: crea/modifica/disattiva; disciplina, politica di prenotazione, approvazione; posizionamento sulla mappa; import CSV.
- **Discipline**: nome e colore.
- **Utenti**: crea/modifica/disattiva; ruolo; reset password (genera password temporanea con `mustChangePassword = true`); import CSV (username, nome, email, ruolo).
- **Classi**: crea/modifica/disattiva (al cambio d'anno si disattivano le vecchie).
- **Orario**: fasce orarie, impostazioni (§5 Settings), limiti settimanali, giorni di chiusura, orario curricolare (§6.6).
- **Tutte le prenotazioni**: elenco filtrabile per aula, docente, data, stato; annullamento.
- **Registro attività**: consultazione dell'AuditLog.

### 6.8 Modifiche di configurazione con prenotazioni esistenti

Quando una modifica tocca prenotazioni o lezioni future già presenti:
- **nuovo giorno di chiusura** su date con prenotazioni, **aula resa non prenotabile o disattivata**, **politica dell'aula cambiata**: l'admin vede un'**anteprima** delle prenotazioni coinvolte e deve confermare il loro **annullamento in blocco** con un motivo (es. "Chiusura: elezioni", "Aula non disponibile"), visibile ai docenti nello storico e registrato nell'AuditLog. Senza conferma la modifica non viene salvata.
- **fasce orarie**: non si possono eliminare né cambiare orario se hanno prenotazioni o lezioni future; si possono solo disattivare da una data (`validUntil`), con la stessa anteprima e annullamento in blocco delle occorrenze successive.
- Il cambio di date dell'anno scolastico non accorcia le serie esistenti; se `schoolYearEnd` viene anticipato, si applica la stessa anteprima per le occorrenze oltre la nuova data.

## 7. Autenticazione e sicurezza (fase attuale: username + password)

L'applicazione sarà **esposta su Internet** (§8, Deploy): i punti seguenti sono obbligatori, non opzionali.

- Login con username e password; nessuna registrazione pubblica.
- Password hashate con argon2id; mai salvate né registrate in chiaro (nemmeno nei log).
- Regole minime: almeno 10 caratteri; cambio obbligatorio al primo accesso e dopo un reset.
- **Rate limiting** sul login (es. 5 tentativi falliti in 15 minuti per username e per IP, poi blocco temporaneo), persistito nel database (non solo in memoria); i tentativi falliti vanno nell'AuditLog. Il reverse proxy deve inoltrare l'IP reale del client.
- Sessione con cookie `HttpOnly`, `Secure`, `SameSite=Lax`; scadenza dopo inattività (es. 8 ore).
- Protezione CSRF sulle azioni che modificano dati (Auth.js e le Server Actions di Next.js la gestiscono: verificare che sia attiva).
- **Autorizzazione sempre lato server**: ogni azione controlla ruolo, politica dell'aula e proprietà della prenotazione; nascondere un pulsante nell'interfaccia non basta.
- Input validati con Zod lato server; query solo tramite Prisma (niente SQL concatenato).
- Header di sicurezza (CSP, `X-Content-Type-Options`, `Referrer-Policy`, HSTS).
- Segreti solo in variabili d'ambiente (`.env`, con `.env.example` versionato senza valori reali).
- Dati personali ridotti al minimo (nome, username, email istituzionale): niente dati sugli studenti oltre al nome della classe.

## 8. Requisiti non funzionali

- **Responsive**: usabile da smartphone (vista elenco prioritaria su schermi piccoli) e da PC/LIM.
- **Accessibilità**: contrasto adeguato, navigazione da tastiera, etichette sui campi, stato non indicato solo dal colore.
- **Prestazioni**: la pagina di disponibilità deve caricarsi in meno di 1 secondo con ~90 aule, l'orario curricolare completo e un anno di prenotazioni.
- **Lingua e formati**: tutto in italiano, date `gg/mm/aaaa`, settimana che inizia di lunedì.
- **Deploy**: server interno della scuola, raggiungibile anche dall'esterno. Docker Compose con app, PostgreSQL e reverse proxy con HTTPS automatico (es. Caddy). Serve un dominio pubblico (es. `aule.<dominio-scuola>`), che è anche prerequisito per il futuro OAuth Google. Documentare in `docs/deploy.md` (incluso chi gestisce il server: da definire con la scuola).
- **Backup**: dump PostgreSQL **automatico giornaliero** con rotazione (es. 14 giorni), più script documentato per backup e ripristino manuali.

## 9. Predisposizione per il login con Google (fase futura)

Da **non** implementare ora, ma l'architettura deve consentirlo aggiungendo un provider senza modificare il resto. È il metodo di accesso previsto a regime.

- Tenere separati l'identità (account di login) e l'utente applicativo: usare il modello `Account` di Auth.js collegato a `User`, così uno stesso utente può avere sia password sia account Google.
- Il collegamento avverrà tramite **email istituzionale**: per questo `email` deve essere univoca e compilata per tutti gli utenti reali già da ora.
- Al momento dell'attivazione:
  - consentire solo account del dominio della scuola, verificando lato server **sia** il claim `hd` **sia** il dominio dell'email (il parametro `hd` nella richiesta da solo non basta);
  - accettare solo utenti già presenti nel database e attivi: niente creazione automatica di account, oppure creazione automatica con ruolo docente solo se esplicitamente configurata;
  - il ruolo resta gestito nell'app, non derivato da Google.
- Prerequisiti organizzativi, a carico della scuola: approvazione dell'amministratore Google Workspace, app OAuth di tipo "Interna", dominio pubblico con HTTPS per l'URI di redirect, valutazione privacy/GDPR con il DPO. Lasciare un file `docs/google-auth.md` con questi punti e i passi tecnici previsti.
- Nella sezione privacy di `docs/google-auth.md` segnalare al DPO che **docente, classe e motivo** delle prenotazioni sono visibili a tutti gli utenti autenticati.
- Rendere il login con password disattivabile tramite variabile d'ambiente (`AUTH_PASSWORD_ENABLED=false`) per quando Google sarà l'unico metodo; un account admin di emergenza deve restare utilizzabile.

## 10. Struttura del progetto (indicativa)

```
/app                 pagine (App Router)
  /(auth)/login
  /disponibilita     elenco + mappa
  /aule/[id]         dettaglio e vista settimanale
  /prenotazioni      le mie prenotazioni
  /approvazioni      richieste in attesa (staff, admin)
  /orario            orario curricolare: griglia per aula, import CSV (staff, admin)
  /admin/...         edifici, aule, discipline, utenti, classi, orario, impostazioni, prenotazioni, registro
/lib
  /booking           logica di dominio: conflitti, ricorrenze, annullamenti, approvazioni, limiti (pura, testabile)
  /auth              configurazione Auth.js, controlli di ruolo
  /validation        schemi Zod
/prisma              schema.prisma, migrazioni, seed.ts
/tests               unit (Vitest) ed e2e (Playwright)
/docs                google-auth.md, deploy.md
```

La logica delle prenotazioni (calcolo delle occorrenze, conflitti con prenotazioni e lezioni, chiusure, annullamento "da qui in poi", limite settimanale, stato iniziale `PENDING`/`ACTIVE`) deve stare in `/lib/booking` come **funzioni pure** separate dall'interfaccia, così da poterla testare a fondo.

## 11. Dati di esempio (seed)

- 1 admin (`admin` / password temporanea stampata in console al primo avvio, con cambio obbligatorio).
- 1 utente staff e 3 docenti di prova.
- Fasce orarie: 1ª–6ª ora da lunedì a venerdì, con orari di esempio facilmente modificabili.
- Impostazioni: anno scolastico 2026/27 (inizio 14/09/2026, ultimo giorno di lezione 09/06/2027, fine anno 31/08/2027, date modificabili), con le vacanze principali come giorni di chiusura; finestra singole 60 giorni; nessun limite settimanale attivo.
- **Edifici, piani, discipline e aule reali** dall'Appendice B, già posizionati sulla mappa schematica seguendo a grandi linee la planimetria. Aula Magna con politica `STAFF_ONLY`; almeno un laboratorio con `requiresApproval` per poter provare il flusso.
- Alcune classi di esempio e un piccolo orario curricolare su alcuni laboratori.
- Alcune prenotazioni singole, una ricorrente e una richiesta in attesa, per avere subito dati da vedere.

## 12. Test richiesti

Unit (obbligatori, sulla logica in `/lib/booking`):
- generazione delle occorrenze settimanali tra due date, con chiusure saltate;
- rilevamento dei conflitti, anche parziali (una sola fascia su due occupata), con prenotazioni, richieste in attesa e lezioni;
- annullamento "solo questa", "questa e le successive", "tutta la serie";
- rifiuto delle prenotazioni nel passato, oltre la finestra massima, oltre `schoolYearEnd`, in giorni di chiusura, su aule non prenotabili, su aule `STAFF_ONLY` da parte di un docente;
- stato iniziale `PENDING` per aule con approvazione e per superamento del limite settimanale; esenzione di staff e admin;
- scadenza delle richieste non approvate entro l'inizio della fascia;
- passaggio ora legale/solare (fine ottobre, fine marzo): le occorrenze restano alla fascia giusta.

Integrazione:
- due prenotazioni contemporanee sullo stesso slot: una sola riesce (anche se una delle due è `PENDING`);
- un docente non può annullare la prenotazione di un altro né una lezione curricolare (risposta 403);
- un docente non accede alle pagine `/admin`, `/approvazioni`, `/orario`;
- import CSV dell'orario: righe valide, righe in errore, creazione automatica delle classi, conflitti segnalati;
- aggiunta di un giorno di chiusura con prenotazioni esistenti: anteprima e annullamento in blocco.

E2E (Playwright):
- login → disponibilità → prenotazione singola → compare in "Le mie prenotazioni" → annullamento;
- creazione di una ricorrente con un conflitto → creazione delle sole occorrenze libere;
- richiesta su aula con approvazione → approvazione da parte dello staff → la prenotazione risulta attiva per il docente.

## 13. Fasi di sviluppo

Procedere per fasi, con un commit per ogni passo significativo e test verdi prima di passare alla fase successiva.

1. **Base**: progetto, Prisma, schema completo, seed, login con password, layout, controllo dei ruoli (docente, staff, admin).
2. **Prenotazioni singole**: disponibilità in vista elenco, nuova prenotazione (con politica dell'aula), le mie prenotazioni, annullamento.
3. **Ricorrenze**: serie, riepilogo dei conflitti, annullamenti parziali della serie.
4. **Orario curricolare e classi**: lezioni, editor a griglia, import CSV, elenco classi.
5. **Approvazioni e limiti**: stato `PENDING`, pagina richieste, scadenza, limite settimanale.
6. **Mappa**: vista per edificio e piano, editor di posizionamento per l'admin, vista settimanale dell'aula.
7. **Amministrazione**: edifici, aule, discipline, utenti, import CSV, fasce, impostazioni, chiusure con anteprima degli impatti, registro attività.
8. **Rifinitura**: export .ics, accessibilità, responsive, Docker con reverse proxy HTTPS, backup automatici, documentazione di deploy.
9. *(Futura)* Login Google, secondo §9.

## 14. Criteri di accettazione (MVP = fasi 1–7)

- Un docente, in meno di tre clic dalla pagina iniziale, vede quali laboratori sono liberi in una certa ora e ne prenota uno.
- Un'aula occupata da una lezione curricolare non risulta mai prenotabile.
- È impossibile ottenere due prenotazioni attive o in attesa sulla stessa aula, data e fascia, anche con richieste simultanee.
- Una prenotazione ricorrente fino a fine lezioni salta automaticamente i giorni di chiusura e segnala i conflitti prima della conferma.
- Annullare una singola occorrenza non tocca il resto della serie.
- Un docente non può prenotare l'aula magna; una richiesta su un'aula con approvazione resta in attesa finché staff o admin non la approvano.
- Nessuna azione riservata a staff o admin è eseguibile da un docente, nemmeno chiamando direttamente le API.
- Tutti i test del §12 passano.
- Il README spiega installazione, avvio, credenziali di seed, variabili d'ambiente e scelte implementative.

---

## Appendice A — Registro decisioni (revisione del 14/12/2026)

| # | Tema | Decisione |
|---|---|---|
| 1 | Modifiche di configurazione con prenotazioni esistenti | Chiusure e aule rese non prenotabili: anteprima + annullamento in blocco confermato dall'admin, con motivo. Fasce con prenotazioni future: niente modifica/eliminazione, solo disattivazione da una data. |
| 2 | Date dell'anno | Due date distinte: ultimo giorno di lezione (default fine ricorrenze) e fine anno scolastico (limite massimo). Configurabili da interfaccia admin; nessuno storico degli anni. |
| 3 | Giorni | Lezioni lun–ven; sabato supportato ma disattivato. Fasce consecutive = adiacenti per ordine, anche con intervallo in mezzo. |
| 4 | Aule riservate | L'aula magna la prenotano solo preside, vicepresidi, segreteria (→ ruolo Staff) e admin. I laboratori sono prenotabili da tutti i docenti, senza vincoli di indirizzo. |
| 5 | Ruolo Staff | Nuovo ruolo intermedio; politica per aula `ALL` / `STAFF_ONLY`. Nessun sistema di gruppi. |
| 6 | Approvazione | Flag per aula; approvano staff e admin; la richiesta in attesa blocca lo slot; si approva l'intera serie; decade all'inizio della fascia; nessuna notifica email. |
| 7 | Limite per docente | Ore/settimana per tipo di aula, disattivato di default; staff e admin esenti; il superamento non blocca ma manda la richiesta in approvazione. |
| 8–9 | Edifici | Più edifici: Edificio Principale (5 piani, dal seminterrato al sottotetto), Edificio Laboratori (2 piani), Aule esterne. Dati reali dalla planimetria DADA (Appendice B). Aggiunte le entità Building, Floor, Discipline. |
| 10 | Orario curricolare | Le aule occupate da lezioni non sono mai prenotabili. Le lezioni sono serie di tipo `LESSON` gestite da staff e admin. |
| 11 | Fonte dell'orario | Il software orario non ha export: inserimento con editor a griglia per aula e import CSV generico `aula;giorno;fascia;classe;docente`. |
| 12 | Deploy | Server interno raggiungibile dall'esterno; Docker Compose con reverse proxy HTTPS; a regime login con Google OAuth. |
| 13 | Privacy | Docente, classe e motivo visibili a tutti gli utenti autenticati; da segnalare al DPO. |
| 14 | Classi | Elenco `SchoolClass` gestito dall'admin e popolato automaticamente dall'import dell'orario; opzione "Altro / nessuna classe". |
| 15 | Per conto di altri | Anche lo staff può prenotare a nome di un docente. Nelle lezioni il docente è collegato a un utente (username/email nel CSV). |

## Appendice B — Aule dalla planimetria DADA 2026/27

Fonte: `references/PLANIMETRIE DADA 2026-2027.pdf`. Tipo: `LAB` per i laboratori, `MEETING_ROOM` per l'aula magna, `CLASSROOM` per le altre. Capienza e attrezzature non sono nella planimetria: nel seed usare valori plausibili (es. 28) da far correggere all'admin. Le voci segnate "?" vanno verificate con la scuola. La palestra non compare nella planimetria: andrà aggiunta dall'admin.

**Edificio Principale — Seminterrato (livello −1)**

| Codice | Nome | Disciplina |
|---|---|---|
| 01SI | Laboratorio Multimediale 1 | — |
| 02SI | Laboratorio Multimediale 2 | — |
| 03SI | Laboratorio Multimediale 3 | — |
| 04SI | Aula 04SI | — |
| 05SI | Aula 05SI | Tecniche e tecnologie di rappresentazione grafica |
| 06SI | Laboratorio Elettrotecnica | — |
| 07SI | Laboratorio Sistemi – LabVIEW | — |
| 08SI | Laboratorio Elettronica | — |
| 09SI | Aula 09SI | Tecniche e tecnologie di rappresentazione grafica |
| 10SI | Aula 10SI | Geografia |
| 11SI | Aula 11SI | Religione |
| 12SI | Laboratorio TPSEE | — |
| 13SI | Aula 13SI | Scienze |

**Aule esterne (piano unico, livello 0)**

| Codice | Nome | Disciplina |
|---|---|---|
| 84EI | Aula 84EI | Alternativa IRC |
| 85EI | Aula 85EI | — |
| 86EI | Aula 86EI | Informatica – Robotica |
| 87EI | Aula 87EI | Informatica – Robotica |
| 88EI | Aula 88EI | Informatica – Robotica |

**Edificio Principale — Piano terra (livello 0)**

| Codice | Nome | Disciplina |
|---|---|---|
| 14ST | Aula Magna (`STAFF_ONLY`) | — |
| 15ST, 16ST, 17ST, 18ST, 19ST, 21ST, 22ST | Aula <codice> | Inglese |
| 20ST | Aula 20ST | Religione |
| 23ST, 24ST | Aula <codice> | Diritto |

**Edificio Principale — Primo piano (livello 1)**

| Codice | Nome | Disciplina |
|---|---|---|
| 25S1–35S1, 37S1, 38S1 | Aula <codice> | Italiano |
| 36S1 | Aula 36S1 | Sostegno |

**Edificio Principale — Secondo piano (livello 2)**

| Codice | Nome | Disciplina |
|---|---|---|
| 39S2–45S2, 47S2, 48S2 | Aula <codice> | Matematica |
| 46S2 | Aula 46S2 | ? |
| 49S2, 50S2, 51S2 | Aula <codice> | Fisica |
| 52S2 | Aula 52S2 | Scienze |

**Edificio Principale — Sottotetto (livello 3)**

| Codice | Nome | Disciplina |
|---|---|---|
| 53S3 | Aula Biotecnologie Sanitarie | Chimica – Biotecnologie sanitarie |
| 54S3 | Laboratorio Fisica 1 | Fisica ? |
| 55S3 | Laboratorio Fisica 2 | Fisica |

**Edificio Laboratori — Piano terra (livello 0)**

| Codice | Nome | Disciplina |
|---|---|---|
| 56LT | Laboratorio Prove tecnologiche e M.U. | — |
| 57LT | Laboratorio Prototipazione | — |
| 58LT | Aula 58LT | Chimica |
| 59LT | Laboratorio Macchine a fluido | — |
| 60LT | Laboratorio Sistemi automatici industriali | — |
| 61LT | Laboratorio Logistica (61LT) | — |
| 62LT | Laboratorio Energetica | — |
| 64LT | Laboratorio INFO 3 | — |
| 65LT | Laboratorio Logistica (65LT) | — |
| 66LT | Laboratorio INFO 2 | — |
| 67LT | Laboratorio INFO 1 | — |
| 68LT | Laboratorio Sistemi e reti | — |
| 69LT | Aula 3.0 | — |
| 70LT | Laboratorio Smart Lab | — |

**Edificio Laboratori — Primo piano (livello 1)**

| Codice | Nome | Disciplina |
|---|---|---|
| 71L1 | Laboratorio Microbiologia | — |
| 72L1 | Laboratorio Strumentale | — |
| 73L1 | Laboratorio Analisi chimica classi 4ª e 5ª | — |
| 74L1 | Laboratorio Igiene | — |
| 75L1 | Aula 75L1 | Chimica |
| 76L1 | Laboratorio Organica | — |
| 77L1 | Aula 77L1 | Chimica |
| 78L1 | Laboratorio Analisi chimica classi 3ª | — |
| 79L1 | Laboratorio Chimica biennio | — |
| 80L1 | Aula 80L1 | Chimica |

I codici 63 e 81–83 non compaiono nella planimetria.
