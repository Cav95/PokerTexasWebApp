/** Testi italiani per i codici usati dal server. */

export const COMBINATION_LABELS = {
  HIGH_CARD: 'Carta alta',
  PAIR: 'Coppia',
  TWO_PAIRS: 'Doppia coppia',
  TRIS: 'Tris',
  STRAIGHT: 'Scala',
  FLUSH: 'Colore',
  FULL_HOUSE: 'Full',
  POKER: 'Poker',
  STRAIGHT_FLUSH: 'Scala colore',
  ROYAL_FLUSH: 'Scala reale',
};

export const ACTION_LABELS = {
  FOLD: 'Abbandona',
  CHECK: 'Passa',
  CALL: 'Vede',
  RAISE: 'Rilancia',
  ALL_IN: 'All-in',
};

export const PHASE_LABELS = { PREFLOP: 'Pre-flop', FLOP: 'Flop', TURN: 'Turn', RIVER: 'River' };

export const DIFFICULTY_LABELS = { EASY: 'CPU facile', MEDIUM: 'CPU media', HARD: 'CPU difficile' };

const SUIT_LABELS = { CLUBS: 'fiori', DIAMONDS: 'quadri', HEARTS: 'cuori', SPADES: 'picche' };
const VALUE_LABELS = { 11: 'Fante', 12: 'Donna', 13: 'Re', 14: 'Asso' };

/**
 * @param {string} code Es. "HEARTS_12".
 * @returns {string} Es. "Donna di cuori".
 */
export function cardLabel(code) {
  const [suit, value] = code.split('_');
  return `${VALUE_LABELS[value] ?? value} di ${SUIT_LABELS[suit]}`;
}

/**
 * @param {number} value
 * @returns {string} Numero con separatore delle migliaia.
 */
export function formatChips(value) {
  return value.toLocaleString('it-IT', { useGrouping: 'always' });
}
