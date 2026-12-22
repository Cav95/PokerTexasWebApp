'use strict';

const { AppError } = require('../errors');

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
 * Mostra all'utente solo i messaggi degli AppError: quelli delle librerie possono contenere dettagli interni.
 * @param {Error & {status?: number}} err
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
function errorHandler(err, req, res, next) {
  const status = err.status >= 400 && err.status < 600 ? err.status : 500;
  if (!(err instanceof AppError)) console.error(err);
  if (res.headersSent) {
    next(err);
    return;
  }
  const fallback = status < 500 ? 'Richiesta non valida' : 'Errore interno del server';
  res.status(status).json({ error: err instanceof AppError ? err.message : fallback });
}

module.exports = { notFound, errorHandler };
