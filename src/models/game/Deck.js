'use strict';

const { randomInt } = require('node:crypto');

/** Semi del mazzo; insieme al valore formano anche il nome del file immagine. */
const SUITS = Object.freeze(['CLUBS', 'DIAMONDS', 'HEARTS', 'SPADES']);
const MIN_VALUE = 2;
/** L'asso vale 14; può valere 1 solo nella scala minima (vedi HandEvaluator). */
const ACE_VALUE = 14;

/**
 * @typedef {object} Card
 * @property {string} suit Uno dei valori di SUITS.
 * @property {number} value Da 2 a 14 (11 = J, 12 = Q, 13 = K, 14 = A).
 */

/** Mazzo da 52 carte. */
class Deck {
  /** @type {Card[]} */
  #cards;

  /**
   * @param {Card[]} [cards] Ordine prefissato delle carte (usato nei test). Se assente, mazzo mescolato.
   */
  constructor(cards) {
    this.#cards = cards ? [...cards] : Deck.#shuffle(Deck.#createCards());
  }

  /**
   * Estrae le prime carte del mazzo.
   * @param {number} count
   * @returns {Card[]}
   */
  draw(count) {
    if (count > this.#cards.length) throw new Error('Carte insufficienti nel mazzo');
    return this.#cards.splice(0, count);
  }

  /** @returns {Card[]} */
  static #createCards() {
    const cards = [];
    for (const suit of SUITS) {
      for (let value = MIN_VALUE; value <= ACE_VALUE; value++) cards.push({ suit, value });
    }
    return cards;
  }

  /**
   * Fisher-Yates con generatore crittografico: con Math.random l'ordine sarebbe prevedibile.
   * @param {Card[]} cards
   * @returns {Card[]}
   */
  static #shuffle(cards) {
    for (let i = cards.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  }
}

/**
 * Codice testuale di una carta, uguale al nome del file immagine.
 * @param {Card} card
 * @returns {string} Es. "HEARTS_12".
 */
function cardCode(card) {
  return `${card.suit}_${card.value}`;
}

module.exports = { Deck, SUITS, ACE_VALUE, cardCode };
