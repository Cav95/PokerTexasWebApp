'use strict';

const { Deck } = require('./Deck');
const { HandEvaluator } = require('./HandEvaluator');
const { uncalledBet, buildPots } = require('./pots');
const { AppError } = require('../../errors');

/** Fasi della mano con il numero di carte comuni scoperte all'inizio di ciascuna. */
const PHASES = Object.freeze([
  { name: 'PREFLOP', cards: 0 },
  { name: 'FLOP', cards: 3 },
  { name: 'TURN', cards: 1 },
  { name: 'RIVER', cards: 1 },
]);

const ACTIONS = Object.freeze(['FOLD', 'CHECK', 'CALL', 'RAISE', 'ALL_IN']);

/** Azione non consentita dalle regole del poker. */
class IllegalActionError extends AppError {
  /** @param {string} message */
  constructor(message) {
    super(400, message);
    this.name = 'IllegalActionError';
  }
}

/**
 * @typedef {object} HandPlayer
 * @property {string} id
 * @property {number} chips Fiches non ancora puntate.
 * @property {import('./Deck').Card[]} cards
 * @property {number} phaseBet Puntata nella fase corrente.
 * @property {number} totalBet Puntata nell'intera mano.
 * @property {boolean} folded
 * @property {number|null} actedAt Puntata da coprire quando ha agito l'ultima volta nella fase; null se non ha agito.
 * @property {string|null} lastAction
 */

/**
 * Una mano di Texas Hold'em, dai bui all'assegnazione del piatto.
 * Non conosce timer, rete o utenti: riceve azioni e cambia stato, così è interamente testabile.
 */
class PokerHand {
  /**
   * @param {object} options
   * @param {{id: string, chips: number}[]} options.players Giocatori con fiches, in senso orario.
   * @param {number} options.smallBlindIndex Indice del piccolo buio; il grande buio è il successivo.
   * @param {number} options.minBet Puntata minima, pari al grande buio.
   * @param {Deck} [options.deck]
   */
  constructor({ players, smallBlindIndex, minBet, deck = new Deck() }) {
    if (players.length < 2) throw new Error('Servono almeno due giocatori');
    this.deck = deck;
    this.minBet = minBet;
    // Il piccolo buio è sempre il primo della lista, come nel gioco originale
    const ordered = [...players.slice(smallBlindIndex), ...players.slice(0, smallBlindIndex)];
    /** @type {HandPlayer[]} */
    this.players = ordered.map(({ id, chips }) => ({
      id,
      chips,
      cards: this.deck.draw(2),
      phaseBet: 0,
      totalBet: 0,
      folded: false,
      actedAt: null,
      lastAction: null,
    }));
    this.phaseIndex = 0;
    /** @type {import('./Deck').Card[]} */
    this.communityCards = [];
    this.currentBet = minBet;
    this.lastRaiseSize = minBet;
    this.result = null;
    this.#bet(this.players[0], Math.floor(minBet / 2));
    this.#bet(this.players[1], minBet);
    this.turnIndex = this.#nextToAct(2);
  }

  /** @returns {string} Nome della fase corrente. */
  get phase() {
    return PHASES[this.phaseIndex].name;
  }

  /** @returns {string} */
  get smallBlindId() {
    return this.players[0].id;
  }

  /** @returns {string} */
  get bigBlindId() {
    return this.players[1].id;
  }

  /** @returns {number} Totale delle fiches puntate nella mano. */
  get pot() {
    return this.players.reduce((sum, p) => sum + p.totalBet, 0);
  }

  /** @returns {HandPlayer|null} Giocatore di turno, o null se il giro di puntate è chiuso. */
  get currentPlayer() {
    return this.result || this.turnIndex === -1 ? null : this.players[this.turnIndex];
  }

  /**
   * @param {string} id
   * @returns {HandPlayer|undefined}
   */
  getPlayer(id) {
    return this.players.find((p) => p.id === id);
  }

  /**
   * Azioni consentite al giocatore di turno.
   * @returns {{canCheck: boolean, toCall: number, canRaise: boolean, minRaiseTo: number, maxRaiseTo: number, canAllIn: boolean}|null}
   */
  legalActions() {
    const player = this.currentPlayer;
    if (!player) return null;
    const missing = this.currentBet - player.phaseBet;
    const maxRaiseTo = player.phaseBet + player.chips;
    const minRaiseTo = this.currentBet + this.lastRaiseSize;
    const opponentsCanReply = this.#active().some((p) => p !== player && p.chips > 0);
    // Un all-in inferiore al rilancio minimo non riapre le puntate a chi aveva già agito
    const reopened = player.actedAt === null || this.currentBet - player.actedAt >= this.lastRaiseSize;
    const mayExceedBet = opponentsCanReply && reopened;
    return {
      canCheck: missing === 0,
      toCall: Math.min(missing, player.chips),
      canRaise: mayExceedBet && maxRaiseTo >= minRaiseTo,
      minRaiseTo,
      maxRaiseTo,
      canAllIn: player.chips <= missing || mayExceedBet,
    };
  }

  /**
   * Applica l'azione del giocatore di turno.
   * @param {string} playerId
   * @param {string} action Una delle ACTIONS.
   * @param {number} [raiseTo] Solo per RAISE: puntata totale da raggiungere nella fase.
   * @throws {IllegalActionError} Se l'azione non è consentita; lo stato resta invariato.
   */
  act(playerId, action, raiseTo) {
    const player = this.currentPlayer;
    if (!player || player.id !== playerId) throw new IllegalActionError('Non è il tuo turno');
    const legal = this.legalActions();

    switch (action) {
      case 'FOLD':
        player.folded = true;
        break;
      case 'CHECK':
        if (!legal.canCheck) throw new IllegalActionError('Non puoi passare: devi coprire la puntata');
        break;
      case 'CALL':
        if (legal.toCall === 0) throw new IllegalActionError('Non c’è nessuna puntata da coprire');
        this.#bet(player, legal.toCall);
        break;
      case 'RAISE':
        if (!legal.canRaise) throw new IllegalActionError('Non puoi rilanciare');
        if (!Number.isSafeInteger(raiseTo) || raiseTo < legal.minRaiseTo || raiseTo > legal.maxRaiseTo) {
          throw new IllegalActionError(
            `Il rilancio deve essere tra ${legal.minRaiseTo} e ${legal.maxRaiseTo} fiches`,
          );
        }
        this.#bet(player, raiseTo - player.phaseBet);
        break;
      case 'ALL_IN':
        if (!legal.canAllIn) throw new IllegalActionError('Non puoi andare all-in ora');
        this.#bet(player, player.chips);
        break;
      default:
        throw new IllegalActionError('Azione non valida');
    }

    this.#registerRaise(player);
    player.actedAt = this.currentBet;
    player.lastAction = action !== 'FOLD' && player.chips === 0 ? 'ALL_IN' : action;
    this.#afterAction();
  }

  /**
   * Ritira un giocatore che abbandona il tavolo, anche fuori dal suo turno.
   * @param {string} playerId
   */
  forceFold(playerId) {
    const player = this.getPlayer(playerId);
    if (!player || player.folded || this.result) return;
    const wasTurn = this.currentPlayer === player;
    player.folded = true;
    player.lastAction = 'FOLD';
    if (wasTurn || this.#active().length === 1) {
      this.#afterAction();
    } else if (this.currentPlayer) {
      // Il giocatore di turno potrebbe non avere più avversari in grado di rispondere
      this.turnIndex = this.#nextToAct(this.turnIndex);
    }
  }

  /**
   * Passa alla fase successiva, o allo showdown dopo il river.
   * Da chiamare solo quando il giro di puntate è chiuso (currentPlayer nullo).
   */
  advance() {
    if (this.result) return;
    if (this.currentPlayer) throw new Error('Giro di puntate non concluso');
    if (this.phaseIndex === PHASES.length - 1) {
      this.#finish();
      return;
    }
    this.phaseIndex++;
    this.communityCards.push(...this.deck.draw(PHASES[this.phaseIndex].cards));
    this.currentBet = 0;
    this.lastRaiseSize = this.minBet;
    for (const player of this.players) {
      player.phaseBet = 0;
      player.actedAt = null;
      if (!player.folded && player.chips > 0) player.lastAction = null;
    }
    this.turnIndex = this.#nextToAct(0);
  }

  /**
   * Combinazione attuale di un giocatore con le carte scoperte finora.
   * @param {string} playerId
   * @returns {import('./HandEvaluator').Evaluation}
   */
  evaluate(playerId) {
    return HandEvaluator.evaluate([...this.getPlayer(playerId).cards, ...this.communityCards]);
  }

  /** @returns {HandPlayer[]} Giocatori ancora in corsa per il piatto. */
  #active() {
    return this.players.filter((p) => !p.folded);
  }

  /**
   * @param {HandPlayer} player
   * @param {number} amount Limitato alle fiches disponibili.
   */
  #bet(player, amount) {
    const actual = Math.min(amount, player.chips);
    player.chips -= actual;
    player.phaseBet += actual;
    player.totalBet += actual;
  }

  /**
   * Aggiorna la puntata da coprire; solo un rilancio completo cambia il rilancio minimo.
   * @param {HandPlayer} player
   */
  #registerRaise(player) {
    const increase = player.phaseBet - this.currentBet;
    if (increase <= 0) return;
    this.lastRaiseSize = Math.max(this.lastRaiseSize, increase);
    this.currentBet = player.phaseBet;
  }

  /** Conclude la mano se resta un solo giocatore, altrimenti passa il turno. */
  #afterAction() {
    if (this.#active().length === 1) {
      this.#finish();
      return;
    }
    this.turnIndex = this.#nextToAct(this.turnIndex + 1);
  }

  /**
   * Cerca in senso orario il prossimo giocatore che deve agire.
   * @param {number} from
   * @returns {number} Indice, o -1 se il giro è chiuso.
   */
  #nextToAct(from) {
    for (let i = 0; i < this.players.length; i++) {
      const index = (from + i) % this.players.length;
      if (this.#mustAct(this.players[index])) return index;
    }
    return -1;
  }

  /**
   * @param {HandPlayer} player
   * @returns {boolean}
   */
  #mustAct(player) {
    if (player.folded || player.chips === 0) return false;
    const opponents = this.#active().filter((p) => p !== player);
    if (opponents.every((p) => p.chips === 0)) {
      // Tutti gli altri sono all-in: resta solo da coprire la puntata più alta, se serve
      return player.phaseBet < Math.max(...opponents.map((p) => p.phaseBet));
    }
    return player.actedAt === null || player.phaseBet < this.currentBet;
  }

  /** Restituisce le puntate non coperte e assegna i piatti ai vincitori. */
  #finish() {
    const refund = uncalledBet(this.players);
    if (refund) {
      const player = this.getPlayer(refund.id);
      player.chips += refund.amount;
      player.totalBet -= refund.amount;
    }
    const isShowdown = this.#active().length > 1;
    const evaluations = new Map(isShowdown ? this.#active().map((p) => [p.id, this.evaluate(p.id)]) : []);
    const winnings = new Map();
    for (const { amount, eligible } of buildPots(this.players)) {
      const winners = isShowdown ? PokerHand.#bestOf(eligible, evaluations) : eligible;
      const share = Math.floor(amount / winners.length);
      // Le fiches indivisibili vanno ai primi vincitori a partire dal piccolo buio
      winners.forEach((id, i) => {
        const extra = i < amount % winners.length ? 1 : 0;
        winnings.set(id, (winnings.get(id) ?? 0) + share + extra);
      });
    }
    for (const [id, amount] of winnings) this.getPlayer(id).chips += amount;
    this.turnIndex = -1;
    this.result = {
      isShowdown,
      evaluations,
      winners: [...winnings].map(([id, amount]) => ({ id, amount })),
    };
  }

  /**
   * @param {string[]} ids
   * @param {Map<string, import('./HandEvaluator').Evaluation>} evaluations
   * @returns {string[]} I vincitori; più di uno in caso di parità.
   */
  static #bestOf(ids, evaluations) {
    return ids.reduce((best, id) => {
      if (best.length === 0) return [id];
      const diff = HandEvaluator.compare(evaluations.get(id), evaluations.get(best[0]));
      if (diff > 0) return [id];
      return diff === 0 ? [...best, id] : best;
    }, []);
  }
}

module.exports = { PokerHand, IllegalActionError, ACTIONS };
