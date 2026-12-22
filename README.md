# Poker Texas Hold'em

Texas Hold'em multigiocatore, da 2 a 4 giocatori, per la rete locale aziendale. Si gioca dal browser, senza installare nulla e senza connessione a Internet. I posti liberi possono essere occupati da giocatori CPU, quindi si può giocare anche da soli.

È la versione web del gioco Java *OOP24-poker-tex* (licenza MIT, vedi [Crediti](#crediti)).

![Tavolo da gioco](docs/img/4-gioco.png)

## Requisiti

- Docker e Docker Compose (consigliato), oppure
- Node.js 22.9 o successivo

## Configurazione

Copiare `.env.example` in `.env` e, se serve, modificare i valori.

| Variabile | Descrizione | Default |
|-----------|-------------|---------|
| `PORT` | Porta HTTP | `3000` |
| `DATA_DIR` | Cartella dei file JSON (con Docker è sempre `/app/data`) | `./data` |
| `TURN_TIMEOUT_SECONDS` | Secondi per ogni turno, da 5 a 300 | `30` |
| `COOKIE_SECURE` | `true` solo se l'applicazione è pubblicata in HTTPS | `false` |

Non ci sono segreti da configurare: i token di sessione sono casuali e restano in memoria.

## Avvio con Docker (consigliato)

```bash
docker compose up -d --build
```

L'applicazione è raggiungibile su `http://<indirizzo-server>:<PORT>`.

## Avvio senza Docker

```bash
npm ci --omit=dev
npm start
```

## Sviluppo

```bash
npm ci          # installa anche ESLint e Prettier
npm run dev     # riavvio automatico a ogni modifica
npm test        # test automatici
npm run lint    # controllo di stile
```

## Come funziona

- Il server conduce il gioco: mescola, applica le regole e invia a ogni browser solo ciò che quel giocatore può vedere. Le carte altrui non lasciano il server prima dello showdown.
- Gli aggiornamenti arrivano con Server-Sent Events (`GET /api/tables/:id/events`); le azioni sono normali richieste POST.
- **Tavoli e sessioni sono in memoria**: un riavvio interrompe le partite in corso. Le statistiche sono salvate in `data/statistics.json`.
- L'accesso è solo con nickname, senza password. Un nickname non può essere usato da due persone insieme, ma le statistiche appartengono al nome, non alla persona.

```
src/
  models/       JsonRepository, StatisticsModel
  models/game/  Regole del poker: mazzo, combinazioni, mano, piatti, CPU
  services/     Sessioni, tavoli, tempi di gioco
  controllers/  Gestione delle richieste
  routes/       Rotte delle pagine e delle API
  middleware/   Sessione, CSRF, validazione, limiti, errori
  views/        Pagine HTML
public/         CSS, JS client, immagini
tests/          Test automatici
docs/           Manuali Word e schermate
```

## Differenze dal gioco Java

- Il full batte il colore (nel programma Java era il contrario).
- A parità di mano il piatto si divide.
- Chi è all-in vince solo la parte che ha coperto (piatti secondari).
- Il rilancio minimo è pari all'ultimo rilancio; l'importo indicato è il totale della puntata nella fase.
- Non c'è la pausa: con più persone è sostituita dal tempo massimo per turno.

## Documentazione

- [Specifiche](Specifiche.md)
- [Manuale utente](docs/Manuale_Utente.docx)
- [Manuale di installazione](docs/Manuale_Installazione.docx)
- [Registro delle modifiche](CHANGELOG.md)

## Crediti

Regole, parametri della CPU e immagini derivano da *OOP24-poker-tex*, © 2024 Mattia Cavina, Matteo Grandini, Matilde Mariani, Ilaria Piras, licenza MIT ([testo](public/img/LICENSE-OOP24-poker-tex.txt)).
