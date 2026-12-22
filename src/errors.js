'use strict';

/** Errore previsto: il messaggio è scritto per l'utente e può essergli mostrato. */
class AppError extends Error {
  /**
   * @param {number} status Codice HTTP di errore.
   * @param {string} message
   */
  constructor(status, message) {
    super(message);
    this.name = 'AppError';
    this.status = status;
  }
}

module.exports = { AppError };
