'use strict';

/**
 * @typedef {object} Contribution
 * @property {string} id
 * @property {number} totalBet Fiches puntate nell'intera mano.
 * @property {boolean} folded
 */

/**
 * Calcola la parte di puntata che nessun avversario ha coperto e che va restituita.
 * @param {Contribution[]} players
 * @returns {{id: string, amount: number}|null}
 */
function uncalledBet(players) {
  const [top, second] = [...players].sort((a, b) => b.totalBet - a.totalBet);
  const amount = top.totalBet - (second?.totalBet ?? 0);
  return amount > 0 && !top.folded ? { id: top.id, amount } : null;
}

/**
 * Divide le puntate in piatto principale e piatti secondari: chi è all-in può vincere
 * da ogni avversario al massimo quanto ha puntato lui stesso.
 * @param {Contribution[]} players
 * @returns {{amount: number, eligible: string[]}[]}
 */
function buildPots(players) {
  const active = players.filter((p) => !p.folded);
  // Il livello 0 va tenuto: se i bui lasciano il tavolo può vincere chi non ha ancora puntato
  const levels = [...new Set(active.map((p) => p.totalBet))].sort((a, b) => a - b);
  const pots = levels.map((level, i) => {
    const previous = levels[i - 1] ?? 0;
    // L'ultimo piatto raccoglie anche quanto puntato oltre il livello da chi poi ha abbandonato
    const cap = i === levels.length - 1 ? Infinity : level;
    return {
      amount: players.reduce((sum, p) => sum + Math.max(0, Math.min(p.totalBet, cap) - previous), 0),
      eligible: active.filter((p) => p.totalBet >= level).map((p) => p.id),
    };
  });
  return pots.filter((pot) => pot.amount > 0);
}

module.exports = { uncalledBet, buildPots };
