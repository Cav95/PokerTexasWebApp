'use strict';

const { AppError } = require('../errors');

const HEARTBEAT_MS = 20_000;
const MAX_PAGES_PER_PLAYER = 4;

/** Lobby e azioni ai tavoli. */
class TableController {
  /**
   * @param {object} services
   * @param {import('../services/SessionService')} services.sessions
   * @param {import('../services/TableService')} services.tables
   */
  constructor({ sessions, tables }) {
    this.sessions = sessions;
    this.tables = tables;
  }

  /** @type {import('express').RequestHandler} */
  list = (req, res) => {
    res.json({ tables: this.tables.list(), currentTableId: this.tables.tableIdOf(req.session.playerId) });
  };

  /** @type {import('express').RequestHandler} */
  create = (req, res) => {
    res.status(201).json({ id: this.tables.create(req.session, req.body).id });
  };

  /** @type {import('express').RequestHandler} */
  join = (req, res) => {
    this.tables.join(req.params.id, req.session);
    res.status(204).end();
  };

  /** @type {import('express').RequestHandler} */
  leave = (req, res) => {
    this.#table(req);
    this.tables.leave(req.session.playerId);
    res.status(204).end();
  };

  /** @type {import('express').RequestHandler} */
  start = (req, res) => {
    this.#table(req).start(req.session.playerId);
    res.status(204).end();
  };

  /** @type {import('express').RequestHandler} */
  rematch = (req, res) => {
    this.#table(req).rematch(req.session.playerId);
    res.status(204).end();
  };

  /** @type {import('express').RequestHandler} */
  act = (req, res) => {
    this.#table(req).act(req.session.playerId, req.body);
    res.status(204).end();
  };

  /**
   * Flusso Server-Sent Events: invia lo stato del tavolo a ogni cambiamento.
   * @type {import('express').RequestHandler}
   */
  events = (req, res) => {
    const table = this.#table(req);
    const { playerId, token } = req.session;
    const player = table.humans.find((p) => p.id === playerId);
    if (player.connections >= MAX_PAGES_PER_PLAYER)
      throw new AppError(429, 'Troppe pagine aperte sul tavolo');

    res.set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();

    const send = () => {
      // Chi si è alzato dal tavolo non deve più riceverne lo stato
      if (this.tables.tableIdOf(playerId) !== table.id) finish();
      else res.write(`data: ${JSON.stringify(table.viewFor(playerId))}\n\n`);
    };
    const finish = () => {
      // Alzandosi per ultimi si ricevono sia 'change' sia 'closed'
      if (res.writableEnded) return;
      res.write('event: closed\ndata: {}\n\n');
      res.end();
    };
    const heartbeat = setInterval(() => {
      this.sessions.touch(token);
      res.write(': ping\n\n');
    }, HEARTBEAT_MS);

    table.on('change', send);
    table.on('closed', finish);
    res.on('close', () => {
      clearInterval(heartbeat);
      table.off('change', send);
      table.off('closed', finish);
      table.disconnect(playerId);
    });
    table.connect(playerId);
  };

  /**
   * @param {import('express').Request} req
   * @returns {import('../services/GameTable')}
   */
  #table(req) {
    return this.tables.getForPlayer(req.params.id, req.session.playerId);
  }
}

module.exports = TableController;
