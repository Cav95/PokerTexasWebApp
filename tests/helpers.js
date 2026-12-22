'use strict';

const { Deck } = require('../src/models/game/Deck');

const SUIT_BY_LETTER = { C: 'CLUBS', D: 'DIAMONDS', H: 'HEARTS', S: 'SPADES' };
const VALUE_BY_LETTER = { T: 10, J: 11, Q: 12, K: 13, A: 14 };

/**
 * Converte una notazione compatta in carte.
 * @param {string} text Es. "AH TC 9D".
 * @returns {import('../src/models/game/Deck').Card[]}
 */
function cards(text) {
  return text
    .trim()
    .split(/\s+/)
    .map(([value, suit]) => ({
      suit: SUIT_BY_LETTER[suit],
      value: VALUE_BY_LETTER[value] ?? Number(value),
    }));
}

/**
 * Mazzo con ordine noto: prima due carte per giocatore (dal piccolo buio), poi le carte comuni.
 * @param {string} text
 * @returns {Deck}
 */
function stackedDeck(text) {
  return new Deck(cards(text));
}

module.exports = { cards, stackedDeck };
