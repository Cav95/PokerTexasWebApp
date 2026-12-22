'use strict';

/**
 * Legge un intero da una variabile d'ambiente, segnalando subito i valori errati.
 * @param {string} name
 * @param {number} fallback
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function readInteger(name, fallback, min, max) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} deve essere un intero tra ${min} e ${max}`);
  }
  return value;
}

module.exports = Object.freeze({
  port: readInteger('PORT', 3000, 0, 65535),
  turnTimeoutMs: readInteger('TURN_TIMEOUT_SECONDS', 30, 5, 300) * 1000,
  /** Da attivare solo se l'applicazione è pubblicata in HTTPS (es. dietro un reverse proxy). */
  cookieSecure: process.env.COOKIE_SECURE === 'true',
});
