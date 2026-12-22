'use strict';

/** Statistiche personali del giocatore collegato. */
class StatisticsController {
  /** @param {{statistics: import('../models/StatisticsModel')}} services */
  constructor({ statistics }) {
    this.statistics = statistics;
  }

  /** @type {import('express').RequestHandler} */
  show = async (req, res) => {
    res.json(await this.statistics.find(req.session.nickname));
  };

  /** @type {import('express').RequestHandler} */
  reset = async (req, res) => {
    await this.statistics.reset(req.session.nickname);
    res.status(204).end();
  };
}

module.exports = StatisticsController;
