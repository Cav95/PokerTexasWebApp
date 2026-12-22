'use strict';

const { AppError } = require('../errors');

const WINDOW_MS = 60 * 1000;

/**
 * Limita le richieste al minuto per chiave (di norma l'indirizzo IP).
 * @param {object} options
 * @param {number} options.max
 * @param {(req: import('express').Request) => string} [options.keyOf]
 * @returns {import('express').RequestHandler}
 */
function rateLimit({ max, keyOf = (req) => req.ip }) {
  let counters = new Map();
  let windowStart = Date.now();
  return (req, res, next) => {
    if (Date.now() - windowStart >= WINDOW_MS) {
      counters = new Map();
      windowStart = Date.now();
    }
    const key = keyOf(req);
    const count = (counters.get(key) ?? 0) + 1;
    counters.set(key, count);
    if (count > max) throw new AppError(429, 'Troppe richieste, riprova tra un minuto');
    next();
  };
}

module.exports = { rateLimit };
