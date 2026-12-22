# Nome programma

Applicazione web per la rete locale aziendale. Funziona senza connessione a Internet e salva i dati in un database documentale basato su file JSON.

## Requisiti

- Node.js 22 LTS (per l'esecuzione diretta), oppure
- Docker e Docker Compose (per l'esecuzione in container)

## Configurazione

1. Copiare `.env.example` in `.env`.
2. Impostare i valori, in particolare `SESSION_SECRET` con una stringa casuale lunga.

| Variabile | Descrizione | Default |
|-----------|-------------|---------|
| `PORT` | Porta HTTP | `3000` |
| `DATA_DIR` | Cartella dei file JSON | `./data` |
| `SESSION_SECRET` | Segreto per le sessioni | — |

## Avvio con Docker (consigliato)

```bash
docker compose up -d --build
```

L'applicazione è raggiungibile su `http://<indirizzo-server>:<PORT>`. I dati sono salvati nella cartella `data/` dell'host.

## Avvio senza Docker

```bash
npm install
npm start
```

## Test

```bash
npm test
```

## Struttura del progetto

```
src/           Codice backend (pattern MVC)
  models/      Model e accesso ai dati JSON (JsonRepository)
  views/       Template HTML
  controllers/ Gestione delle richieste
  routes/      Rotte Express
  services/    Logica di business condivisa
  middleware/  Sicurezza, validazione, gestione errori
public/        File statici (CSS, JS, immagini, vendor/ con Bootstrap locale)
data/          Database JSON (non versionato)
tests/         Test automatici
docs/          Manuale utente e manuale di installazione (Word)
```

## Documentazione

- [Manuale utente](docs/Manuale_Utente.docx)
- [Manuale di installazione](docs/Manuale_Installazione.docx)
- [Registro delle modifiche](CHANGELOG.md)
