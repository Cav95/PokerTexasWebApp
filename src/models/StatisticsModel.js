'use strict';

const JsonRepository = require('./JsonRepository');
const { COMBINATIONS } = require('./game/HandEvaluator');

const COUNTERS = Object.freeze(['gamesPlayed', 'gamesWon', 'handsPlayed', 'handsWon']);
const EMPTY = Object.freeze({
  gamesPlayed: 0,
  gamesWon: 0,
  handsPlayed: 0,
  handsWon: 0,
  biggestWin: 0,
  bestCombination: null,
});

/** Statistiche dei giocatori, una scheda per nickname (senza distinguere maiuscole e minuscole). */
class StatisticsModel {
  /** @param {JsonRepository} [repository] */
  constructor(repository = new JsonRepository('statistics')) {
    this.repository = repository;
  }

  /**
   * @param {string} nickname
   * @returns {Promise<object>} Statistiche con le percentuali di vittoria (0-1).
   */
  async find(nickname) {
    const key = StatisticsModel.#key(nickname);
    const doc = (await this.repository.findAll()).find((item) => item.key === key);
    const stats = Object.fromEntries(
      Object.keys(EMPTY).map((field) => [field, doc?.[field] ?? EMPTY[field]]),
    );
    return {
      ...stats,
      gameWinRate: stats.gamesPlayed ? stats.gamesWon / stats.gamesPlayed : 0,
      handWinRate: stats.handsPlayed ? stats.handsWon / stats.handsPlayed : 0,
    };
  }

  /**
   * Somma nuovi risultati a quelli esistenti.
   * @param {string} nickname
   * @param {object} delta Contatori da sommare, più eventuali biggestWin e bestCombination.
   * @returns {Promise<object>}
   */
  async add(nickname, delta) {
    StatisticsModel.#validate(delta);
    const key = StatisticsModel.#key(nickname);
    return this.repository.upsert(
      (item) => item.key === key,
      (current) => {
        const stats = { ...EMPTY, ...current };
        for (const field of COUNTERS) stats[field] += delta[field] ?? 0;
        stats.biggestWin = Math.max(stats.biggestWin, delta.biggestWin ?? 0);
        if (COMBINATIONS.indexOf(delta.bestCombination) > COMBINATIONS.indexOf(stats.bestCombination)) {
          stats.bestCombination = delta.bestCombination;
        }
        return { ...stats, key, nickname };
      },
    );
  }

  /**
   * Azzera le statistiche di un giocatore.
   * @param {string} nickname
   * @returns {Promise<object>}
   */
  async reset(nickname) {
    const key = StatisticsModel.#key(nickname);
    return this.repository.upsert(
      (item) => item.key === key,
      () => ({ ...EMPTY, key, nickname }),
    );
  }

  /** @param {string} nickname */
  static #key(nickname) {
    return nickname.toLowerCase();
  }

  /** @param {object} delta */
  static #validate(delta) {
    for (const field of [...COUNTERS, 'biggestWin']) {
      const value = delta[field] ?? 0;
      if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Statistica non valida: ${field}`);
    }
    if (delta.bestCombination && !COMBINATIONS.includes(delta.bestCombination)) {
      throw new Error('Combinazione non valida');
    }
  }
}

module.exports = StatisticsModel;
