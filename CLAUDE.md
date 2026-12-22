# CLAUDE.md — Regole aziendali per lo sviluppo del programma

Questo file contiene le regole aziendali che Claude deve seguire per sviluppare il programma.
Le regole marcate **OBBLIGATORIO** non sono negoziabili: se una richiesta le viola, fermati e chiedi conferma prima di procedere.

---
## Dove sono le richieste fondamentali
- All'interno delle specifiche di progetto (file `SPECIFICHE.md`), che descrivono le funzionalità richieste.
- In questo file, che descrive le regole aziendali per lo sviluppo del programma e la struttura del progetto.
- Se si richiede a claude in chat delle modifiche al programma, il file se necessario deve essere aggiornato di conseguenza.
- Il file dovrà contenere quando possibile anche le schermate del programma e i digrammi di flusso, per chiarire meglio le richieste.

## 1. Vincoli di sicurezza (OBBLIGATORIO)

### Da non fare
- **Nessuna connessione a Internet**, né a runtime né nel codice servito al browser:
  - niente CDN (Bootstrap, font, icone, librerie JS devono essere copiati in locale, es. `public/vendor/`);
  - niente chiamate HTTP verso servizi esterni, telemetria, analytics o font remoti.
- **Nessun accesso a file o database esterni** al programma. L'applicazione legge e scrive solo nella propria cartella dati (vedi §3).
- Non inserire mai credenziali, password, token o chiavi nel codice o nel repository: usare variabili d'ambiente (file `.env`, escluso da Git tramite `.gitignore`; fornire un `.env.example`).
- Non usare `eval`, `new Function`, `child_process` con input dell'utente, né costruire percorsi di file a partire da input non validati.
- Non esporre mai stack trace o dettagli interni all'utente in caso di errore: loggare i dettagli solo nei log del server.
- Non lavorare il cartelle esterne al progetto (es. `node_modules/`, cartelle di sistema, cartelle di altri progetti) e non eseguire comandi che possano modificare il sistema operativo o altri programmi.

### Da fare
- Seguire le linee guida **OWASP Top 10**. In particolare:
  - **Validare e sanificare tutti gli input** lato server (non fidarsi mai della validazione lato client).
  - **Prevenire XSS**: fare l'escape dell'output nelle viste; nel frontend usare `textContent` invece di `innerHTML` per dati dinamici.
  - **Prevenire path traversal**: i nomi dei file JSON non devono mai derivare direttamente da input utente.
  - **Autenticazione**: password salvate solo come hash (`bcrypt` o `argon2`), mai in chiaro; sessioni con cookie `HttpOnly`, `SameSite=Strict`.
  - **Protezione CSRF** sui form che modificano dati.
  - Header di sicurezza HTTP (es. con `helmet`), inclusa una **Content-Security-Policy** che consenta solo risorse `'self'`.
  - Rate limiting sugli endpoint di login.
- Gestire gli errori senza esporre stack trace o dettagli interni all'utente; registrare i dettagli solo nei log del server.
- Ridurre al minimo le dipendenze npm: prima di aggiungerne una, valutare se è davvero necessaria. Eseguire `npm audit` dopo ogni modifica alle dipendenze e bloccare le versioni con `package-lock.json`.

---

## 2. Architettura e stack tecnologico

- **Tipo di applicazione**: web application, distribuita in un **container Docker** e pubblicata solo sulla **rete locale aziendale**.
- **Backend**: JavaScript su **Node.js** (versione LTS), con **Express**, organizzato secondo il pattern **MVC**.
- **Frontend**: **HTML5 e CSS3**; **Bootstrap** (copia locale, non CDN) per la parte grafica se necessario. JavaScript lato client solo dove serve.
- **Persistenza**: database documentale basato su **file JSON** gestito internamente (vedi §3).

### Struttura delle cartelle

```
/
├── src/
│   ├── models/        # Classi del modello e accesso ai dati JSON
│   ├── views/         # Template HTML
│   ├── controllers/   # Logica di gestione delle richieste
│   ├── routes/        # Definizione delle rotte Express
│   ├── services/      # Logica di business condivisa
│   ├── middleware/    # Autenticazione, validazione, gestione errori
│   └── app.js         # Punto di ingresso
├── public/            # CSS, JS client, immagini, vendor/ (Bootstrap locale)
├── data/              # File JSON del database (montato come volume Docker)
├── tests/             # Test automatici
├── docs/              # Manuali Word (utente e installazione)
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── README.md
└── CHANGELOG.md
```

- I **controller** non accedono direttamente ai file JSON: passano sempre dai **model**.
- Le **view** non contengono logica di business.

---

## 3. Database documentale JSON

- Un file JSON per collezione (es. `data/utenti.json`, `data/ordini.json`), nella sola cartella `data/`.
- Tutto l'accesso ai dati passa da **un'unica classe repository** riutilizzata da tutti i model (principio DRY).
- **Scritture atomiche**: scrivere su un file temporaneo e poi rinominarlo, per evitare file corrotti in caso di crash.
- **Accesso concorrente**: serializzare le scritture sullo stesso file (coda o lock), per evitare perdita di dati.
- Ogni documento ha un `id` univoco (es. `crypto.randomUUID()`) e i campi `createdAt` / `updatedAt`.
- Validare la struttura dei dati prima di salvarli.
- Se il file non esiste, crearlo vuoto all'avvio; non andare mai in errore per assenza della cartella `data/`.

---

## 4. Principi di programmazione

- **Leggibilità**: codice chiaro, nomi descrittivi, funzioni brevi e con una sola responsabilità.
- **Commenti**: ogni classe, funzione e metodo pubblico ha un commento **JSDoc** (descrizione, `@param`, `@returns`). I commenti spiegano il *perché*, non ripetono il codice.
- **OOP**: usare classi ES6 per model, servizi e repository.
- **DRY**: non duplicare codice; estrarre la logica comune in servizi, middleware o utility.
- **Stile**: usare ESLint e Prettier con la configurazione del progetto; `const`/`let` (mai `var`); `async/await` per l'I/O.
- **Lingua**: [DA DEFINIRE — es. codice in inglese, commenti e testi dell'interfaccia in italiano].

---

## 5. Test

- Scrivere test automatici (es. con il test runner integrato di Node `node --test`, o Jest) per model, servizi e controller.
- Prima di considerare concluso un lavoro, eseguire i test e verificare che passino tutti.
- Ogni bug corretto deve avere un test che ne impedisca la ricomparsa.

---

## 6. Versionamento (Git)

- Il codice è gestito con **Git**.
- Commit piccoli e con messaggi descrittivi (es. formato *Conventional Commits*: `feat:`, `fix:`, `docs:`).
- Non committare: `node_modules/`, `.env`, la cartella `data/` con dati reali, file di log.
- Versioni del programma secondo il **Semantic Versioning** (`MAJOR.MINOR.PATCH`), allineate tra `package.json` e `CHANGELOG.md`.

---

## 7. Docker

- `Dockerfile` basato su un'immagine Node LTS ufficiale e leggera (es. `node:<versione>-alpine`).
- Il container gira con **utente non root**.
- La cartella `data/` è montata come **volume**, in modo che i dati sopravvivano agli aggiornamenti del container.
- La porta e le altre impostazioni sono configurabili tramite variabili d'ambiente.
- Le dipendenze vengono installate in fase di build (`npm ci --omit=dev`): il container non deve scaricare nulla all'avvio.

---

## 8. Documentazione da aggiornare a ogni modifica (OBBLIGATORIO)

Al termine di **ogni** modifica funzionale, aggiornare:

| File | Contenuto |
|------|-----------|
| `README.md` | Descrizione, requisiti, installazione, avvio (anche con Docker), configurazione. |
| `CHANGELOG.md` | Modifiche per versione, formato [Keep a Changelog](https://keepachangelog.com/it-IT/) (sezioni *Aggiunto*, *Modificato*, *Corretto*, *Rimosso*). |
| `docs/Manuale_Utente.docx` | Istruzioni d'uso per l'utente finale, con linguaggio non tecnico. |
| `docs/Manuale_Installazione.docx` | Istruzioni di installazione e configurazione per il personale IT. |

Se una modifica non richiede di aggiornare uno dei documenti, dichiararlo esplicitamente nel riepilogo finale.

---

## 9. Modo di lavorare di Claude

- Prima di modifiche ampie, presentare un piano e attendere conferma.
- In caso di dubbio o di requisito ambiguo, chiedere invece di supporre.
- A fine lavoro fornire un breve riepilogo: cosa è stato modificato, test eseguiti, documentazione aggiornata.
