'use strict';

const { COOKIE_NAME } = require('../middleware/session');

/** Accesso con nickname e uscita. */
class SessionController {
  /**
   * @param {object} services
   * @param {import('../services/SessionService')} services.sessions
   * @param {import('../services/TableService')} services.tables
   * @param {boolean} cookieSecure
   */
  constructor({ sessions, tables }, cookieSecure) {
    this.sessions = sessions;
    this.tables = tables;
    this.cookieOptions = { httpOnly: true, sameSite: 'strict', secure: cookieSecure, path: '/' };
  }

  /** @type {import('express').RequestHandler} */
  create = (req, res) => {
    const session = this.sessions.create(req.body.nickname);
    // La vecchia sessione si chiude solo dopo che la nuova è stata accettata
    if (req.session) this.sessions.end(req.session);
    res.cookie(COOKIE_NAME, session.token, this.cookieOptions);
    res.status(201).json(this.#view(session));
  };

  /** @type {import('express').RequestHandler} */
  show = (req, res) => {
    res.json(this.#view(req.session));
  };

  /** @type {import('express').RequestHandler} */
  destroy = (req, res) => {
    this.sessions.end(req.session);
    res.clearCookie(COOKIE_NAME, this.cookieOptions);
    res.status(204).end();
  };

  /** @param {import('../services/SessionService').Session} session */
  #view({ nickname, csrfToken, playerId }) {
    return { nickname, csrfToken, tableId: this.tables.tableIdOf(playerId) };
  }
}

module.exports = SessionController;
