# Changelog

Tutte le modifiche rilevanti a questo progetto sono documentate in questo file.

Il formato segue [Keep a Changelog](https://keepachangelog.com/it-IT/1.1.0/)
e il progetto adotta il [Semantic Versioning](https://semver.org/lang/it/).

## [Non rilasciato]

## [0.1.0] - 2026-12-10

### Aggiunto
- Struttura iniziale del progetto secondo il pattern MVC.
- Classe `JsonRepository` per il database documentale JSON (scritture atomiche e serializzate).
- Gestione centralizzata degli errori e header di sicurezza con `helmet`.
- Configurazione Docker (`Dockerfile`, `docker-compose.yml`) con utente non root e volume dati.
- Bozze del manuale utente e del manuale di installazione.
