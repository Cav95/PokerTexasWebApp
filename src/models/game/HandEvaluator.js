'use strict';

const { SUITS, ACE_VALUE } = require('./Deck');

const HAND_SIZE = 5;

/**
 * Combinazioni in ordine di forza crescente.
 * Nota: nel programma Java originale il colore batteva il full; qui vale l'ordine ufficiale.
 */
const COMBINATIONS = Object.freeze([
  'HIGH_CARD',
  'PAIR',
  'TWO_PAIRS',
  'TRIS',
  'STRAIGHT',
  'FLUSH',
  'FULL_HOUSE',
  'POKER',
  'STRAIGHT_FLUSH',
  'ROYAL_FLUSH',
]);

/**
 * @typedef {object} Evaluation
 * @property {string} type Una delle COMBINATIONS.
 * @property {import('./Deck').Card[]} cards Le (massimo) cinque carte che formano la mano.
 * @property {number[]} score Punteggio confrontabile: [forza, spareggio1, spareggio2, ...].
 */

/** Riconosce e confronta le combinazioni di poker. */
class HandEvaluator {
  /**
   * Trova la combinazione migliore. Accetta anche meno di cinque carte (es. pre-flop).
   * @param {import('./Deck').Card[]} cards Da 1 a 7 carte.
   * @returns {Evaluation}
   */
  static evaluate(cards) {
    const sorted = [...cards].sort((a, b) => b.value - a.value);
    const groups = HandEvaluator.#groupByValue(sorted);
    const flushCards = SUITS.map((suit) => sorted.filter((c) => c.suit === suit)).find(
      (sameSuit) => sameSuit.length >= HAND_SIZE,
    );

    const straightFlush = flushCards && HandEvaluator.#findStraight(flushCards);
    if (straightFlush) {
      const isRoyal = straightFlush[0].value === ACE_VALUE;
      return HandEvaluator.#straightResult(isRoyal ? 'ROYAL_FLUSH' : 'STRAIGHT_FLUSH', straightFlush);
    }
    const [first, second] = groups;
    if (first.length === 4) return HandEvaluator.#groupResult('POKER', sorted, [first]);
    if (first.length === 3 && second?.length >= 2) {
      return HandEvaluator.#groupResult('FULL_HOUSE', sorted, [first, second.slice(0, 2)]);
    }
    if (flushCards) return HandEvaluator.#groupResult('FLUSH', flushCards, []);
    const straight = HandEvaluator.#findStraight(sorted);
    if (straight) return HandEvaluator.#straightResult('STRAIGHT', straight);
    if (first.length === 3) return HandEvaluator.#groupResult('TRIS', sorted, [first]);
    if (first.length === 2 && second?.length === 2) {
      return HandEvaluator.#groupResult('TWO_PAIRS', sorted, [first, second]);
    }
    if (first.length === 2) return HandEvaluator.#groupResult('PAIR', sorted, [first]);
    return HandEvaluator.#groupResult('HIGH_CARD', sorted, []);
  }

  /**
   * Confronta due valutazioni.
   * @param {Evaluation} a
   * @param {Evaluation} b
   * @returns {number} Positivo se vince a, negativo se vince b, 0 in caso di parità.
   */
  static compare(a, b) {
    const length = Math.max(a.score.length, b.score.length);
    for (let i = 0; i < length; i++) {
      const diff = (a.score[i] ?? 0) - (b.score[i] ?? 0);
      if (diff !== 0) return diff;
    }
    return 0;
  }

  /**
   * Raggruppa per valore: prima i gruppi più numerosi, poi i valori più alti.
   * @param {import('./Deck').Card[]} sorted Carte in ordine decrescente.
   * @returns {import('./Deck').Card[][]}
   */
  static #groupByValue(sorted) {
    const byValue = new Map();
    for (const card of sorted) {
      byValue.set(card.value, [...(byValue.get(card.value) ?? []), card]);
    }
    return [...byValue.values()].sort((a, b) => b.length - a.length || b[0].value - a[0].value);
  }

  /**
   * Cerca la scala più alta, compresa quella minima A-2-3-4-5.
   * @param {import('./Deck').Card[]} sorted Carte in ordine decrescente.
   * @returns {import('./Deck').Card[]|null} Cinque carte dalla più alta alla più bassa.
   */
  static #findStraight(sorted) {
    const unique = sorted.filter((card, i) => i === 0 || card.value !== sorted[i - 1].value);
    // L'asso in coda permette di riconoscere la scala minima
    if (unique[0]?.value === ACE_VALUE) unique.push(unique[0]);
    const rank = (card, index) => (index > 0 && card.value === ACE_VALUE ? 1 : card.value);
    for (let i = 0; i + HAND_SIZE <= unique.length; i++) {
      const last = i + HAND_SIZE - 1;
      if (rank(unique[i], i) - rank(unique[last], last) === HAND_SIZE - 1) return unique.slice(i, last + 1);
    }
    return null;
  }

  /**
   * @param {string} type
   * @param {import('./Deck').Card[]} straight
   * @returns {Evaluation}
   */
  static #straightResult(type, straight) {
    return { type, cards: straight, score: [COMBINATIONS.indexOf(type), straight[0].value] };
  }

  /**
   * Completa i gruppi (coppie, tris, ...) con le carte più alte rimaste (kicker).
   * @param {string} type
   * @param {import('./Deck').Card[]} sorted
   * @param {import('./Deck').Card[][]} groups
   * @returns {Evaluation}
   */
  static #groupResult(type, sorted, groups) {
    const main = groups.flat();
    const kickers = sorted.filter((card) => !main.includes(card)).slice(0, HAND_SIZE - main.length);
    return {
      type,
      cards: [...main, ...kickers],
      score: [COMBINATIONS.indexOf(type), ...groups.map((g) => g[0].value), ...kickers.map((c) => c.value)],
    };
  }
}

module.exports = { HandEvaluator, COMBINATIONS };
