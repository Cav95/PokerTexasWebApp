# Changelog

Tutte le modifiche rilevanti a questo progetto sono documentate in questo file.

Il formato segue [Keep a Changelog](https://keepachangelog.com/it-IT/1.1.0/)
e il progetto adotta il [Semantic Versioning](https://semver.org/lang/it/).

## [Non rilasciato]

## [1.0.0] - 2026-12-22

### Aggiunto
- Texas Hold'em multigiocatore da 2 a 4 giocatori, con tavoli, turni a tempo e riconnessione.
- Giocatori CPU facoltativi, con tre livelli di difficoltà.
- Accesso con nickname, statistiche personali e pagina delle regole.
- Protezione CSRF, limiti di richieste e validazione lato server.
- Test automatici, ESLint e Prettier.

### Modificato
- Content-Security-Policy limitata a `'self'` e senza `upgrade-insecure-requests`, che nella rete locale senza HTTPS bloccava stili e script.
- Il gestore degli errori mostra all'utente solo i messaggi previsti dal programma.
- `JsonRepository`: nuovo metodo `upsert`.
- `Dockerfile`: le dipendenze si installano solo da `package-lock.json`.

### Corretto
- Rispetto al gioco Java: ordine tra full e colore, divisione del piatto in caso di parità, piatti secondari.

### Rimosso
- Variabile `SESSION_SECRET`, non necessaria.

## [0.1.0] - 2026-12-10

### Aggiunto
- Struttura iniziale del progetto secondo il pattern MVC.
- Classe `JsonRepository` per il database documentale JSON (scritture atomiche e serializzate).
- Gestione centralizzata degli errori e header di sicurezza con `helmet`.
- Configurazione Docker (`Dockerfile`, `docker-compose.yml`) con utente non root e volume dati.
- Bozze del manuale utente e del manuale di installazione.
