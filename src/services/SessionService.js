'use strict';

const { randomBytes, randomUUID } = require('node:crypto');
const { AppError } = require('../errors');

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const SWEEP_INTERVAL_MS = 60 * 1000;
const MAX_SESSIONS = 500;

/**
 * @typedef {object} Session
 * @property {string} token Segreto contenuto nel cookie: non va mai inviato agli altri giocatori.
 * @property {string} csrfToken
 * @property {string} playerId Identificativo pubblico del giocatore.
 * @property {string} nickname
 * @property {number} lastSeen
 */

/** Sessioni in memoria: un nickname può essere usato da una sola sessione alla volta. */
class SessionService {
  /** @type {Map<string, Session>} */
  #sessions = new Map();

  /**
   * @param {object} [options]
   * @param {(session: Session) => void} [options.onEnd] Chiamata quando una sessione termina o scade.
   * @param {() => number} [options.now]
   */
  constructor({ onEnd = () => {}, now = Date.now } = {}) {
    this.onEnd = onEnd;
    this.now = now;
    this.sweepTimer = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS);
    this.sweepTimer.unref();
  }

  /**
   * @param {string} nickname Già validato.
   * @returns {Session}
   */
  create(nickname) {
    this.sweep();
    const key = nickname.toLowerCase();
    if ([...this.#sessions.values()].some((s) => s.nickname.toLowerCase() === key)) {
      throw new AppError(409, 'Questo nickname è già in uso, scegline un altro');
    }
    if (this.#sessions.size >= MAX_SESSIONS) throw new AppError(503, 'Troppi giocatori collegati');
    const session = {
      token: randomBytes(32).toString('base64url'),
      csrfToken: randomBytes(32).toString('base64url'),
      playerId: randomUUID(),
      nickname,
      lastSeen: this.now(),
    };
    this.#sessions.set(session.token, session);
    return session;
  }

  /**
   * Restituisce la sessione e ne rinnova la scadenza.
   * @param {string|undefined} token
   * @returns {Session|null}
   */
  touch(token) {
    const session = this.#sessions.get(token);
    if (!session || this.#isExpired(session)) return null;
    session.lastSeen = this.now();
    return session;
  }

  /** @param {Session} session */
  end(session) {
    if (this.#sessions.delete(session.token)) this.onEnd(session);
  }

  /** Elimina le sessioni inattive, liberando i nickname. */
  sweep() {
    for (const session of [...this.#sessions.values()]) {
      if (this.#isExpired(session)) this.end(session);
    }
  }

  /** Ferma il controllo periodico. */
  close() {
    clearInterval(this.sweepTimer);
  }

  /** @param {Session} session */
  #isExpired(session) {
    return this.now() - session.lastSeen > IDLE_TIMEOUT_MS;
  }
}

module.exports = SessionService;
