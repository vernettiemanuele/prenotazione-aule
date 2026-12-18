# Prenotazione aule e laboratori — I.I.S. "M. Delpozzo"

Applicazione web per la prenotazione delle aule e dei laboratori dell'I.I.S. "M. Delpozzo" di Cuneo.
La specifica completa è in [`SPEC.md`](SPEC.md).

**Stato:** fase 1 di 9 completata (base: progetto, schema dati, seed, login con password, layout, controllo dei ruoli).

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

## Struttura

```
app/(auth)/          login e cambio password
app/(app)/           area protetta: disponibilità, prenotazioni, approvazioni, orario, admin
auth.ts              configurazione Auth.js (provider Credentials)
proxy.ts             Content-Security-Policy, rinnovo della sessione, redirect al login
lib/auth/            hash delle password, rate limiting, permessi, utente corrente
lib/booking/         logica delle prenotazioni (dalla fase 2): funzioni pure e testabili
lib/validation/      schemi Zod
prisma/              schema, migrazioni, seed (aule reali dalla planimetria DADA)
tests/unit           test unitari
tests/integration    test di integrazione su database SQLite temporanei
tests/e2e            test end-to-end (Playwright)
```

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
- **Annullamento.** Il proprietario annulla senza motivo. Staff e admin possono annullare le prenotazioni altrui solo indicando un motivo, che il docente vede nello storico. In questa fase lo fanno dal servizio (`cancelBookingGroup`); la relativa interfaccia arriverà con la gestione staff.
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
- **Utenti da CSV (provvisorio, fino all'area admin della fase 7).** `npm run import:utenti` salta gli username già presenti e richiede il cambio password al primo accesso. Le password temporanee generate finiscono in `<file>-password.csv`, accanto al CSV (anche questo in `dati/`, mai in git). Con `--password X` tutti ricevono la stessa password: va usato solo in sviluppo.
- **Classi.** Le gestiscono staff e admin dalla sezione Orario (`/orario/classi`): aggiunta e disattivazione. I nomi sono normalizzati in maiuscolo con spazi singoli ("4a  inf" → "4A INF"). Dall'editor a griglia si può scrivere una classe nuova, che viene creata alla conferma.
- **Approvazioni.** La pagina "Richieste in attesa" (`/approvazioni`) mostra una scheda per richiesta: una serie intera, oppure le ore prenotate insieme. Si approva o si rifiuta tutto il gruppo, e il rifiuto chiede un motivo, visibile al docente nello storico. Accanto alla voce del menu c'è il numero di richieste in attesa.
- **Scadenza delle richieste.** È calcolata alla lettura, senza job periodici: la verifica parte quando si aprono Disponibilità, Le mie prenotazioni e Approvazioni, e prima di ogni decisione. Le ore in attesa già iniziate diventano `REJECTED` con il motivo "Scaduta". Una serie decade quando non le resta nessuna data in attesa.
- **Limite settimanale.** La settimana va da lunedì a domenica. Contano le ore (righe `Booking` di tipo `BOOKING`, quindi non le lezioni) attive e in attesa del docente, nelle aule dello stesso tipo. Raggiungere il limite è ammesso, superarlo manda la richiesta in approvazione. In una ricorrente basta una settimana oltre il limite perché tutta la serie vada in approvazione. Il controllo avviene nella stessa transazione della scrittura. L'esenzione dipende da chi prenota: staff e admin sono esenti anche quando prenotano per conto di un docente. I limiti si configurano dall'area admin (fase 7); fino ad allora si impostano nella tabella `WeeklyLimit`, ad esempio con `npm run db:studio`.
- **Mappa.** I riquadri sono elementi HTML posizionati, non un SVG: sono link veri, raggiungibili da tastiera, e ognuno ha un nome accessibile completo (codice, nome, stato, occupante). Una cella della griglia misura 30 px; i piani larghi scorrono in orizzontale. Edificio, piano, aula selezionata e livello (stato o discipline) stanno nell'URL, quindi la pagina funziona anche senza JavaScript e si può condividere un link. Con i filtri attivi le aule che non corrispondono vengono attenuate, non nascoste: una pianta con dei buchi sarebbe difficile da leggere. Nel livello discipline il colore di ogni riquadro è accompagnato dal nome della disciplina (nel riquadro, nella legenda e nel nome accessibile).
- **Vista settimanale dell'aula** (`/aule/[id]?settimana=AAAA-MM-GG`). Mostra la settimana scolastica, da lunedì a venerdì, con lezioni, prenotazioni e richieste in attesa. Le ore libere e future hanno un link "Prenota" che porta al modulo con data e ora già compilate. Si apre dal nome dell'aula nell'elenco e dal dettaglio sulla mappa.
- **Editor della mappa** (`/admin/mappa`, solo admin). Il posizionamento si fa inserendo le coordinate in un modulo (SPEC §6.1: "trascinamento oppure coordinate"): è più semplice e accessibile del trascinamento. Il server rifiuta le aule fuori griglia e quelle sovrapposte, mentre due aule che si toccano sul bordo sono ammesse. La griglia del piano non può diventare più piccola delle aule già posizionate. Ogni modifica finisce nel registro attività.
- **Codice server.** Le regole pure stanno in `lib/booking` (nessun accesso al DB). Le operazioni e le letture che usano Prisma stanno in `lib/server` (`booking-service.ts`, `series-service.ts`, `timetable-service.ts` e le relative letture).
- **Test end-to-end.** Playwright avvia un proprio server sulla porta 3200, con cartella di build `.next-e2e` (variabile `NEXT_DIST_DIR`) e database `prisma/e2e.db`. Può quindi girare mentre `npm run dev` è attivo.
- **SQLite e PostgreSQL.** Per ora lo schema usa solo SQLite. Il passaggio a PostgreSQL per la produzione (fase 8) richiederà un secondo `provider` e un adapter dedicato: il codice applicativo non contiene SQL specifico del database.
- **Avviso di sicurezza noto.** `npm audit` segnala una vulnerabilità (ReDoS nella libreria `effect`) nella CLI di Prisma, che è uno strumento di sviluppo e non fa parte dell'app in esecuzione. Va rivalutata quando uscirà Prisma 8 stabile.
