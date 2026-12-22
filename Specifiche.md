# Specifiche: Poker Texas Hold'em multigiocatore

Versione web del gioco Java `OOP24-poker-tex`, sviluppata secondo le regole di `CLAUDE.md`.

## 1. Requisiti

| N. | Requisito |
|----|-----------|
| R1 | Partite multigiocatore in rete locale, massimo quattro giocatori per tavolo, minimo due. |
| R2 | I posti liberi possono essere occupati dalla CPU (facile, media, difficile), a scelta di chi crea il tavolo. |
| R3 | Accesso con il solo nickname, unico tra i giocatori collegati. |
| R4 | Fiches iniziali da 1.000 a 1.000.000; puntata minima pari a un decimo. |
| R5 | Regole ufficiali del Texas Hold'em, anche dove il gioco Java se ne discostava. |
| R6 | Statistiche per nickname: partite e mani giocate e vinte, combinazione migliore, vincita più alta. |
| R7 | Nessun giocatore può ricevere le carte altrui prima dello showdown. |
| R8 | Interfaccia e manuali in italiano, codice in inglese. |

## 2. Regole di gioco

- Il primo piccolo buio è casuale, poi il ruolo passa in senso orario. Il grande buio è il giocatore successivo.
- Pre-flop inizia chi segue il grande buio; nelle altre fasi inizia il piccolo buio.
- Rilancio minimo: pari all'ultimo rilancio. Un all-in inferiore non riapre il rilancio a chi ha già agito.
- Le puntate non coperte vengono restituite. A parità il piatto si divide; le fiches indivisibili vanno ai primi vincitori dopo il piccolo buio.
- Tempo per turno: 30 secondi (configurabile), 10 se il giocatore è scollegato. Allo scadere passa, se possibile, altrimenti abbandona la mano.
- Chi lascia il tavolo durante la partita perde le fiches rimaste. Gli eliminati possono restare a guardare.
- La partita finisce quando resta un solo giocatore con fiches, o quando restano solo CPU.

## 3. Flusso della partita

```mermaid
flowchart TD
    A[Accesso con nickname] --> B[Elenco tavoli]
    B -->|Crea o si siede| C[Tavolo in attesa]
    C -->|Inizia la partita| D[Nuova mano: bui e carte]
    D --> E[Giro di puntate]
    E -->|Resta un solo giocatore| H[Assegnazione del piatto]
    E -->|Puntate pari| F{River concluso?}
    F -->|No| G[Nuove carte comuni] --> E
    F -->|Sì| S[Showdown] --> H
    H --> I{Più giocatori con fiches e almeno una persona?}
    I -->|Sì| D
    I -->|No| L[Fine partita]
    L -->|Gioca ancora| C
```

## 4. Schermate

| Accesso | Tavoli |
|---|---|
| ![Accesso](docs/img/1-accesso.png) | ![Tavoli](docs/img/2-tavoli.png) |

| In attesa | Gioco |
|---|---|
| ![In attesa](docs/img/3-attesa.png) | ![Gioco](docs/img/4-gioco.png) |

| Showdown | Statistiche |
|---|---|
| ![Showdown](docs/img/5-showdown.png) | ![Statistiche](docs/img/7-statistiche.png) |

## 5. Limiti noti

- Tavoli e sessioni sono in memoria: un riavvio del server interrompe le partite.
- Senza password chiunque può usare un nickname libero e le relative statistiche.
