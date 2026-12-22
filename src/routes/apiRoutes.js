'use strict';

const { Router } = require('express');
const SessionController = require('../controllers/SessionController');
const TableController = require('../controllers/TableController');
const StatisticsController = require('../controllers/StatisticsController');
const { requireSession, requireCsrf, requireSameOrigin } = require('../middleware/session');
const { rateLimit } = require('../middleware/rateLimit');
const { validateBody, parseLogin, parseTable, parseAction } = require('../middleware/validation');

// Dietro Docker più giocatori possono condividere lo stesso IP: il limite di accesso ne tiene conto
const LOGIN_PER_MINUTE = 30;
const CHANGES_PER_MINUTE = 120;

/**
 * Rotte JSON dell'applicazione.
 * @param {object} services
 * @param {{cookieSecure: boolean}} config
 * @returns {Router}
 */
function apiRoutes(services, config) {
  const router = Router();
  const session = new SessionController(services, config.cookieSecure);
  const table = new TableController(services);
  const statistics = new StatisticsController(services);

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post(
    '/session',
    requireSameOrigin,
    rateLimit({ max: LOGIN_PER_MINUTE }),
    validateBody(parseLogin),
    session.create,
  );

  router.use(requireSession);
  router.get('/session', session.show);
  router.get('/tables', table.list);
  router.get('/tables/:id/events', table.events);
  router.get('/statistics', statistics.show);

  // Da qui in poi solo richieste che modificano dati
  router.use(
    requireSameOrigin,
    requireCsrf,
    rateLimit({ max: CHANGES_PER_MINUTE, keyOf: (req) => req.session.playerId }),
  );
  router.delete('/session', session.destroy);
  router.post('/tables', validateBody(parseTable), table.create);
  router.post('/tables/:id/join', table.join);
  router.post('/tables/:id/leave', table.leave);
  router.post('/tables/:id/start', table.start);
  router.post('/tables/:id/rematch', table.rematch);
  router.post('/tables/:id/actions', validateBody(parseAction), table.act);
  router.delete('/statistics', statistics.reset);

  return router;
}

module.exports = apiRoutes;
