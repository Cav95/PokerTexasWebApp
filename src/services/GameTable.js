'use strict';

const { EventEmitter } = require('node:events');
const { randomInt, randomUUID } = require('node:crypto');
const { PokerHand } = require('../models/game/PokerHand');
const { AiStrategy } = require('../models/game/AiStrategy');
const { cardCode } = require('../models/game/Deck');
const { AppError } = require('../errors');

/** La puntata minima è un decimo delle fiches iniziali, come nel gioco originale. */
const MIN_BET_DIVISOR = 10;

const DEFAULT_TIMINGS = Object.freeze({
  turnMs: 30_000,
  /** Chi è scollegato ha meno tempo, per non bloccare gli altri. */
  disconnectedTurnMs: 10_000,
  aiMs: 1_500,
  phaseMs: 1_500,
  handEndMs: 8_000,
});

/**
 * @typedef {object} TablePlayer
 * @property {string} id
 * @property {string} nickname
 * @property {boolean} isAi
 * @property {number} chips
 * @property {number} connections Pagine aperte sul tavolo.
 * @property {boolean} hasLeft Ha abbandonato la partita in corso.
 */

/**
 * Un tavolo: giocatori, tempi e successione delle mani.
 * Emette 'change' a ogni cambio di stato, 'started', 'handEnd' e 'gameEnd' per le statistiche,
 * 'closed' quando il tavolo non esiste più.
 */
class GameTable extends EventEmitter {
  #timer = null;

  /**
   * @param {object} options
   * @param {string} options.name
   * @param {number} options.maxPlayers Da 2 a 4.
   * @param {number} options.initialChips
   * @param {string|null} options.aiDifficulty Difficoltà dei giocatori CPU, null per giocare senza.
   * @param {Partial<typeof DEFAULT_TIMINGS>} [options.timings]
   */
  constructor({ name, maxPlayers, initialChips, aiDifficulty, timings }) {
    super();
    this.setMaxListeners(0);
    this.id = randomUUID();
    this.name = name;
    this.maxPlayers = maxPlayers;
    this.initialChips = initialChips;
    this.minBet = Math.floor(initialChips / MIN_BET_DIVISOR);
    this.aiDifficulty = aiDifficulty;
    this.ai = aiDifficulty ? new AiStrategy(aiDifficulty) : null;
    this.timings = { ...DEFAULT_TIMINGS, ...timings };
    /** @type {TablePlayer[]} In ordine di posto, senso orario. */
    this.players = [];
    this.status = 'WAITING';
    /** @type {PokerHand|null} */
    this.hand = null;
    this.handNumber = 0;
    this.smallBlindSeat = -1;
    /** Cambia a ogni turno: evita che un clic in ritardo valga per il turno successivo. */
    this.turnId = 0;
    this.deadline = null;
    this.winnerName = null;
    this.lastConnectedAt = Date.now();
  }

  /** @returns {TablePlayer[]} Persone presenti al tavolo. */
  get humans() {
    return this.players.filter((p) => !p.isAi && !p.hasLeft);
  }

  /** @returns {string|undefined} Chi può avviare la partita: il primo collegato, altrimenti il primo arrivato. */
  get hostId() {
    return (this.humans.find((p) => p.connections > 0) ?? this.humans[0])?.id;
  }

  /** @returns {boolean} */
  get isJoinable() {
    return this.status === 'WAITING' && this.players.length < this.maxPlayers;
  }

  /**
   * @param {string} id
   * @param {string} nickname
   */
  join(id, nickname) {
    if (this.status !== 'WAITING') throw new AppError(409, 'La partita è già iniziata');
    if (this.players.length >= this.maxPlayers) throw new AppError(409, 'Il tavolo è al completo');
    this.players.push(this.#createPlayer(id, nickname, false));
    this.emit('change');
  }

  /**
   * Avvia la partita, completando i posti liberi con la CPU se previsto.
   * @param {string} playerId
   */
  start(playerId) {
    this.#assertHost(playerId);
    if (this.status !== 'WAITING') throw new AppError(409, 'La partita è già iniziata');
    if (this.ai) {
      for (let n = 1; this.players.length < this.maxPlayers; n++) {
        this.players.push(this.#createPlayer(randomUUID(), `CPU ${n}`, true));
      }
    }
    if (this.players.length < 2) throw new AppError(409, 'Servono almeno due giocatori');
    this.status = 'PLAYING';
    this.handNumber = 0;
    this.winnerName = null;
    // Il primo piccolo buio è casuale: #startHand passa al posto successivo
    this.smallBlindSeat = randomInt(this.players.length);
    this.emit(
      'started',
      this.humans.map((p) => p.nickname),
    );
    this.#startHand();
  }

  /**
   * Riporta il tavolo in attesa dopo la fine di una partita.
   * @param {string} playerId
   */
  rematch(playerId) {
    this.#assertHost(playerId);
    if (this.status !== 'FINISHED') throw new AppError(409, 'La partita non è ancora finita');
    this.players = this.humans;
    for (const player of this.players) player.chips = this.initialChips;
    this.status = 'WAITING';
    this.hand = null;
    this.emit('change');
  }

  /**
   * @param {string} playerId
   * @param {{action: string, raiseTo?: number, turnId: number}} move
   */
  act(playerId, { action, raiseTo, turnId }) {
    if (this.status !== 'PLAYING') throw new AppError(409, 'Nessuna partita in corso');
    if (turnId !== this.turnId) throw new AppError(409, 'Il turno è già passato');
    this.hand.act(playerId, action, raiseTo);
    this.#proceed();
  }

  /**
   * Il giocatore abbandona il tavolo; a partita in corso perde le fiches rimaste.
   * @param {string} playerId
   */
  leave(playerId) {
    const player = this.#findHuman(playerId);
    if (!player) return;
    if (this.status !== 'PLAYING') {
      this.players = this.players.filter((p) => p !== player);
      this.emit('change');
      return;
    }
    player.hasLeft = true;
    player.chips = 0;
    const handWasOver = Boolean(this.hand.result);
    const previousTurn = this.hand.currentPlayer;
    this.hand.forceFold(playerId);
    // Il timer riparte solo se è cambiato qualcosa: gli altri non devono guadagnare tempo
    const changed = this.hand.currentPlayer !== previousTurn || Boolean(this.hand.result) !== handWasOver;
    if (changed && this.humans.length > 0) this.#proceed();
    else this.emit('change');
  }

  /**
   * Segnala l'apertura di una pagina sul tavolo.
   * @param {string} playerId
   */
  connect(playerId) {
    const player = this.#findHuman(playerId);
    if (!player) throw new AppError(403, 'Non sei seduto a questo tavolo');
    player.connections++;
    this.lastConnectedAt = Date.now();
    this.emit('change');
  }

  /**
   * Segnala la chiusura di una pagina sul tavolo.
   * @param {string} playerId
   */
  disconnect(playerId) {
    const player = this.#findHuman(playerId);
    if (!player) return;
    player.connections = Math.max(0, player.connections - 1);
    this.lastConnectedAt = Date.now();
    this.emit('change');
  }

  /** Ferma i timer e avvisa chi è collegato. */
  close() {
    this.#clearTimer();
    this.emit('closed');
  }

  /**
   * Stato del tavolo dal punto di vista di un giocatore.
   * È l'unico punto in cui lo stato esce dal server: le carte altrui compaiono solo allo showdown.
   * @param {string} viewerId
   * @returns {object}
   */
  viewFor(viewerId) {
    const isYourTurn = this.status === 'PLAYING' && this.hand.currentPlayer?.id === viewerId;
    return {
      id: this.id,
      name: this.name,
      status: this.status,
      maxPlayers: this.maxPlayers,
      initialChips: this.initialChips,
      minBet: this.minBet,
      aiDifficulty: this.aiDifficulty,
      youId: viewerId,
      isHost: this.hostId === viewerId,
      winnerName: this.winnerName,
      players: this.players.map((player) => this.#playerView(player, viewerId)),
      hand: this.hand && this.#handView(viewerId),
      actions: isYourTurn ? this.hand.legalActions() : null,
      turnId: this.turnId,
      turnRemainingMs: this.deadline ? Math.max(0, this.deadline - Date.now()) : null,
    };
  }

  /**
   * @param {TablePlayer} player
   * @param {string} viewerId
   */
  #playerView(player, viewerId) {
    const inHand = this.hand?.getPlayer(player.id);
    const isRevealed = player.id === viewerId || this.hand?.result?.evaluations.has(player.id);
    return {
      id: player.id,
      nickname: player.nickname,
      isAi: player.isAi,
      isConnected: player.isAi || player.connections > 0,
      hasLeft: player.hasLeft,
      chips: inHand && !player.hasLeft ? inHand.chips : player.chips,
      bet: inHand?.phaseBet ?? 0,
      isInHand: Boolean(inHand),
      hasFolded: inHand?.folded ?? false,
      lastAction: inHand?.lastAction ?? null,
      role: this.#roleOf(player.id),
      isTurn: this.status === 'PLAYING' && this.hand.currentPlayer?.id === player.id,
      cards: inHand && isRevealed ? inHand.cards.map(cardCode) : null,
    };
  }

  /** @param {string} viewerId */
  #handView(viewerId) {
    const { hand } = this;
    const { result } = hand;
    const you = hand.getPlayer(viewerId);
    return {
      number: this.handNumber,
      phase: hand.phase,
      pot: hand.pot,
      communityCards: hand.communityCards.map(cardCode),
      yourCombination: you && !you.folded ? hand.evaluate(viewerId).type : null,
      result: result && {
        isShowdown: result.isShowdown,
        winners: result.winners.map(({ id, amount }) => ({
          id,
          nickname: this.players.find((p) => p.id === id).nickname,
          amount,
          combination: result.evaluations.get(id)?.type ?? null,
          cards: result.evaluations.get(id)?.cards.map(cardCode) ?? [],
        })),
      },
    };
  }

  /** @param {string} playerId */
  #roleOf(playerId) {
    if (this.hand?.smallBlindId === playerId) return 'SB';
    return this.hand?.bigBlindId === playerId ? 'BB' : null;
  }

  /** Distribuisce una nuova mano a chi ha ancora fiches. */
  #startHand() {
    const alive = this.players.filter((p) => p.chips > 0);
    do {
      this.smallBlindSeat = (this.smallBlindSeat + 1) % this.players.length;
    } while (this.players[this.smallBlindSeat].chips === 0);
    this.handNumber++;
    this.hand = new PokerHand({
      players: alive,
      smallBlindIndex: alive.indexOf(this.players[this.smallBlindSeat]),
      minBet: this.minBet,
    });
    this.#proceed();
  }

  /** Decide cosa deve accadere dopo ogni cambio di stato e avvia il timer relativo. */
  #proceed() {
    this.#clearTimer();
    this.turnId++;
    const { hand, timings } = this;
    const current = hand.currentPlayer;
    if (hand.result) {
      this.#recordHandEnd();
      this.#schedule(() => this.#nextHandOrFinish(), timings.handEndMs);
    } else if (!current) {
      this.#schedule(() => {
        hand.advance();
        this.#proceed();
      }, timings.phaseMs);
    } else {
      const player = this.players.find((p) => p.id === current.id);
      if (player.isAi) this.#schedule(() => this.#playAi(player.id), timings.aiMs);
      else this.#startHumanTurn(player);
    }
    this.emit('change');
  }

  /** @param {TablePlayer} player */
  #startHumanTurn(player) {
    const { turnMs, disconnectedTurnMs } = this.timings;
    const duration = player.connections > 0 ? turnMs : Math.min(turnMs, disconnectedTurnMs);
    this.deadline = Date.now() + duration;
    this.#schedule(() => {
      // Tempo scaduto: passa se è gratis, altrimenti abbandona la mano
      this.hand.act(player.id, this.hand.legalActions().canCheck ? 'CHECK' : 'FOLD');
      this.#proceed();
    }, duration);
  }

  /** @param {string} playerId */
  #playAi(playerId) {
    const { action, raiseTo } = this.ai.decide(this.hand);
    this.hand.act(playerId, action, raiseTo);
    this.#proceed();
  }

  /** Riporta le fiches dalla mano al tavolo e comunica i risultati per le statistiche. */
  #recordHandEnd() {
    const { hand } = this;
    const results = [];
    for (const player of this.players) {
      const inHand = hand.getPlayer(player.id);
      if (!inHand) continue;
      player.chips = player.hasLeft ? 0 : inHand.chips;
      if (player.isAi) continue;
      results.push({
        nickname: player.nickname,
        amountWon: hand.result.winners.find((w) => w.id === player.id)?.amount ?? 0,
        combination: inHand.folded ? null : hand.evaluate(player.id).type,
      });
    }
    this.emit('handEnd', results);
  }

  /** La partita finisce con un solo superstite, o quando restano in gioco solo CPU. */
  #nextHandOrFinish() {
    const alive = this.players.filter((p) => p.chips > 0);
    if (alive.length > 1 && alive.some((p) => !p.isAi)) {
      this.#startHand();
      return;
    }
    const winner = alive.length === 1 ? alive[0] : null;
    this.#clearTimer();
    this.status = 'FINISHED';
    this.winnerName = winner?.nickname ?? 'CPU';
    if (winner && !winner.isAi) this.emit('gameEnd', winner.nickname);
    this.emit('change');
  }

  /**
   * @param {string} id
   * @param {string} nickname
   * @param {boolean} isAi
   * @returns {TablePlayer}
   */
  #createPlayer(id, nickname, isAi) {
    return { id, nickname, isAi, chips: this.initialChips, connections: 0, hasLeft: false };
  }

  /** @param {string} playerId */
  #findHuman(playerId) {
    return this.humans.find((p) => p.id === playerId);
  }

  /** @param {string} playerId */
  #assertHost(playerId) {
    if (this.hostId !== playerId) throw new AppError(403, 'Solo chi gestisce il tavolo può farlo');
  }

  /**
   * @param {() => void} callback
   * @param {number} delay
   */
  #schedule(callback, delay) {
    this.#timer = setTimeout(callback, delay);
  }

  #clearTimer() {
    clearTimeout(this.#timer);
    this.deadline = null;
  }
}

module.exports = GameTable;
