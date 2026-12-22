'use strict';

/** Livelli di difficoltà, con gli stessi parametri del gioco originale. */
const DIFFICULTIES = Object.freeze({
  EASY: { raisingFactor: 0.5, modifier: 0.75 },
  MEDIUM: { raisingFactor: 1, modifier: 1 },
  HARD: { raisingFactor: 2, modifier: 1.25 },
});

const PHASE_MODIFIER = Object.freeze({ PREFLOP: 1, FLOP: 0.75, TURN: 0.6, RIVER: 0.45 });
/** Un rilancio oltre questo multiplo della propria puntata è considerato alto. */
const HIGH_RAISE_THRESHOLD = 1.5;
const HIGH_RAISE_MODIFIER = 0.75;
/** Aumento della probabilità di rilanciare quando nessuno ha ancora puntato. */
const FIRST_TO_BET_INCREMENT = 0.8;

const RAISE_CHANCE = Object.freeze({
  ROYAL_FLUSH: 0.8,
  STRAIGHT_FLUSH: 0.7,
  POKER: 0.6,
  FULL_HOUSE: 0.4,
  FLUSH: 0.3,
  STRAIGHT: 0.25,
  TRIS: 0.2,
  TWO_PAIRS: 0.1,
  PAIR: 0.05,
  HIGH_CARD: 0.01,
});

const CALL_CHANCE = Object.freeze({
  ROYAL_FLUSH: 2,
  STRAIGHT_FLUSH: 1.97,
  POKER: 1.95,
  FULL_HOUSE: 1.9,
  FLUSH: 1.85,
  STRAIGHT: 1.8,
  TRIS: 1.6,
  TWO_PAIRS: 1.1,
  PAIR: 0.9,
  HIGH_CARD: 0.8,
});

/**
 * Giocatore artificiale: più la combinazione è forte, più è probabile che veda o rilanci.
 * Usa solo informazioni che avrebbe anche un giocatore umano al suo posto.
 */
class AiStrategy {
  /**
   * @param {string} difficulty Una chiave di DIFFICULTIES.
   * @param {() => number} [random] Generatore tra 0 e 1, sostituibile nei test.
   */
  constructor(difficulty, random = Math.random) {
    this.settings = DIFFICULTIES[difficulty];
    if (!this.settings) throw new Error(`Difficoltà non valida: ${difficulty}`);
    this.random = random;
  }

  /**
   * Sceglie l'azione per il giocatore di turno.
   * @param {import('./PokerHand').PokerHand} hand
   * @returns {{action: string, raiseTo?: number}}
   */
  decide(hand) {
    const player = hand.currentPlayer;
    const legal = hand.legalActions();
    const { type } = hand.evaluate(player.id);
    if (this.#shouldRaise(type, hand.currentBet)) {
      const raise = this.#raise(hand, legal);
      if (raise) return raise;
    }
    if (legal.canCheck) return { action: 'CHECK' };
    return { action: this.#shouldCall(type, hand, player) ? 'CALL' : 'FOLD' };
  }

  /**
   * @param {string} type
   * @param {number} currentBet
   * @returns {boolean}
   */
  #shouldRaise(type, currentBet) {
    const chance = this.settings.modifier * RAISE_CHANCE[type];
    return this.random() < chance + (currentBet === 0 ? FIRST_TO_BET_INCREMENT : 0);
  }

  /**
   * @param {string} type
   * @param {import('./PokerHand').PokerHand} hand
   * @param {import('./PokerHand').HandPlayer} player
   * @returns {boolean}
   */
  #shouldCall(type, hand, player) {
    let chance = this.settings.modifier * CALL_CHANCE[type] * PHASE_MODIFIER[hand.phase];
    if (player.phaseBet > 0 && hand.currentBet > player.phaseBet * HIGH_RAISE_THRESHOLD) {
      chance *= HIGH_RAISE_MODIFIER;
    }
    return this.random() < chance;
  }

  /**
   * @param {import('./PokerHand').PokerHand} hand
   * @param {object} legal
   * @returns {{action: string, raiseTo?: number}|null} null se le regole non permettono di rilanciare.
   */
  #raise(hand, legal) {
    const wanted = hand.currentBet + Math.floor(hand.minBet * this.settings.raisingFactor);
    const raiseTo = Math.max(wanted, legal.minRaiseTo);
    if (legal.canRaise && raiseTo < legal.maxRaiseTo) return { action: 'RAISE', raiseTo };
    return legal.canAllIn ? { action: 'ALL_IN' } : null;
  }
}

module.exports = { AiStrategy, DIFFICULTIES };
