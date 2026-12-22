'use strict';

const GameTable = require('./GameTable');
const { AppError } = require('../errors');

const MAX_TABLES = 50;
const ABANDONED_AFTER_MS = 5 * 60 * 1000;
const SWEEP_INTERVAL_MS = 60 * 1000;

/** Registro dei tavoli aperti. Ogni giocatore può stare a un solo tavolo alla volta. */
class TableService {
  /** @type {Map<string, GameTable>} */
  #tables = new Map();
  /** @type {Map<string, string>} Da id giocatore a id tavolo. */
  #tableByPlayer = new Map();

  /**
   * @param {object} options
   * @param {import('../models/StatisticsModel')} options.statistics
   * @param {object} [options.timings] Vedi GameTable.
   */
  constructor({ statistics, timings }) {
    this.statistics = statistics;
    this.timings = timings;
    this.sweepTimer = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS);
    this.sweepTimer.unref();
  }

  /** @returns {object[]} Riepilogo dei tavoli per la lobby. */
  list() {
    return [...this.#tables.values()].map((table) => ({
      id: table.id,
      name: table.name,
      status: table.status,
      players: table.players.filter((p) => !p.hasLeft).map((p) => p.nickname),
      maxPlayers: table.maxPlayers,
      initialChips: table.initialChips,
      aiDifficulty: table.aiDifficulty,
      isJoinable: table.isJoinable,
    }));
  }

  /**
   * @param {string} playerId
   * @returns {string|null} Id del tavolo a cui è seduto il giocatore.
   */
  tableIdOf(playerId) {
    return this.#tableByPlayer.get(playerId) ?? null;
  }

  /**
   * Restituisce il tavolo solo a chi vi è seduto.
   * @param {string} tableId
   * @param {string} playerId
   * @returns {GameTable}
   */
  getForPlayer(tableId, playerId) {
    const table = this.#get(tableId);
    if (this.tableIdOf(playerId) !== tableId) throw new AppError(403, 'Non sei seduto a questo tavolo');
    return table;
  }

  /**
   * @param {import('./SessionService').Session} session
   * @param {{name: string, maxPlayers: number, initialChips: number, aiDifficulty: string|null}} options Già validate.
   * @returns {GameTable}
   */
  create(session, options) {
    this.#assertFree(session.playerId);
    if (this.#tables.size >= MAX_TABLES) throw new AppError(503, 'Ci sono troppi tavoli aperti');
    const table = new GameTable({ ...options, timings: this.timings });
    this.#collectStatistics(table);
    this.#tables.set(table.id, table);
    this.#seat(table, session);
    return table;
  }

  /**
   * @param {string} tableId
   * @param {import('./SessionService').Session} session
   */
  join(tableId, session) {
    if (this.tableIdOf(session.playerId) === tableId) return;
    this.#assertFree(session.playerId);
    this.#seat(this.#get(tableId), session);
  }

  /**
   * Fa alzare il giocatore dal suo tavolo, se ne ha uno; chiude il tavolo rimasto vuoto.
   * @param {string} playerId
   */
  leave(playerId) {
    const table = this.#tables.get(this.tableIdOf(playerId));
    if (!table) return;
    this.#tableByPlayer.delete(playerId);
    table.leave(playerId);
    if (table.humans.length === 0) this.#remove(table);
  }

  /** Chiude i tavoli a cui nessuno è collegato da tempo. */
  sweep() {
    const limit = Date.now() - ABANDONED_AFTER_MS;
    for (const table of [...this.#tables.values()]) {
      const isEmpty = table.humans.every((p) => p.connections === 0);
      if (isEmpty && table.lastConnectedAt < limit) this.#remove(table);
    }
  }

  /** Chiude tutti i tavoli e ferma il controllo periodico. */
  close() {
    clearInterval(this.sweepTimer);
    for (const table of [...this.#tables.values()]) this.#remove(table);
  }

  /**
   * @param {string} tableId
   * @returns {GameTable}
   */
  #get(tableId) {
    const table = this.#tables.get(tableId);
    if (!table) throw new AppError(404, 'Il tavolo non esiste più');
    return table;
  }

  /** @param {string} playerId */
  #assertFree(playerId) {
    if (this.tableIdOf(playerId)) throw new AppError(409, 'Sei già seduto a un tavolo');
  }

  /**
   * @param {GameTable} table
   * @param {import('./SessionService').Session} session
   */
  #seat(table, session) {
    table.join(session.playerId, session.nickname);
    this.#tableByPlayer.set(session.playerId, table.id);
  }

  /** @param {GameTable} table */
  #remove(table) {
    this.#tables.delete(table.id);
    for (const player of table.humans) this.#tableByPlayer.delete(player.id);
    table.close();
  }

  /** @param {GameTable} table */
  #collectStatistics(table) {
    table.on('started', (nicknames) => {
      for (const nickname of nicknames) this.#save(nickname, { gamesPlayed: 1 });
    });
    table.on('handEnd', (results) => {
      for (const { nickname, amountWon, combination } of results) {
        this.#save(nickname, {
          handsPlayed: 1,
          handsWon: amountWon > 0 ? 1 : 0,
          biggestWin: amountWon,
          bestCombination: combination,
        });
      }
    });
    table.on('gameEnd', (nickname) => this.#save(nickname, { gamesWon: 1 }));
  }

  /**
   * Un errore di salvataggio non deve interrompere la partita: viene solo registrato nel log.
   * @param {string} nickname
   * @param {object} delta
   */
  #save(nickname, delta) {
    this.statistics
      .add(nickname, delta)
      .catch((err) => console.error('Salvataggio delle statistiche non riuscito:', err));
  }
}

module.exports = TableService;
