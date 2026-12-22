'use strict';

/**
 * Risponde 404 alle richieste che non corrispondono a nessuna rotta.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
function notFound(req, res) {
  res.status(404).json({ error: 'Risorsa non trovata' });
}

/**
 * Gestore centralizzato degli errori.
 * Registra i dettagli nel log del server ma non espone stack trace all'utente.
 * @param {Error & {status?: number}} err
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} _next
 */
function errorHandler(err, req, res, _next) {
  console.error(err);
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  const message = status < 500 ? err.message : 'Errore interno del server';
  res.status(status).json({ error: message });
}

module.exports = { notFound, errorHandler };
