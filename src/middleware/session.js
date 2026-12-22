'use strict';

const { timingSafeEqual } = require('node:crypto');
const { AppError } = require('../errors');

const COOKIE_NAME = 'poker_session';

/**
 * @param {string|undefined} header
 * @returns {string|undefined} Valore del cookie di sessione.
 */
function readSessionCookie(header) {
  const prefix = `${COOKIE_NAME}=`;
  return header
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

/**
 * Collega a req.session la sessione indicata dal cookie, se valida.
 * @param {import('../services/SessionService')} sessions
 * @returns {import('express').RequestHandler}
 */
function loadSession(sessions) {
  return (req, res, next) => {
    req.session = sessions.touch(readSessionCookie(req.headers.cookie));
    next();
  };
}

/** @type {import('express').RequestHandler} Blocca le richieste senza sessione. */
function requireSession(req, res, next) {
  if (!req.session) throw new AppError(401, 'Devi prima scegliere un nickname');
  next();
}

/**
 * Protezione CSRF: le richieste che modificano dati devono portare il token della sessione.
 * @type {import('express').RequestHandler}
 */
function requireCsrf(req, res, next) {
  const received = Buffer.from(req.get('X-CSRF-Token') ?? '');
  const expected = Buffer.from(req.session.csrfToken);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new AppError(403, 'Sessione non valida, ricarica la pagina');
  }
  next();
}

/**
 * Rifiuta le richieste inviate da altri siti. Protegge anche l'accesso, dove non esiste ancora un token.
 * @type {import('express').RequestHandler}
 */
function requireSameOrigin(req, res, next) {
  const origin = req.get('Origin');
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== req.get('Host'))) {
    throw new AppError(403, 'Origine della richiesta non valida');
  }
  next();
}

module.exports = { COOKIE_NAME, loadSession, requireSession, requireCsrf, requireSameOrigin };
