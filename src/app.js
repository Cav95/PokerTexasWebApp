'use strict';

/**
 * Punto di ingresso dell'applicazione.
 * Configura Express, la sicurezza, i file statici, le rotte e la gestione errori.
 */

const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const config = require('./config');
const StatisticsModel = require('./models/StatisticsModel');
const SessionService = require('./services/SessionService');
const TableService = require('./services/TableService');
const apiRoutes = require('./routes/apiRoutes');
const pageRoutes = require('./routes/pageRoutes');
const { loadSession } = require('./middleware/session');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const SECURITY_HEADERS = {
  contentSecurityPolicy: {
    // Le direttive predefinite di helmet ammettono font e stili da qualsiasi sito HTTPS e
    // "upgrade-insecure-requests", che in una rete locale senza HTTPS bloccherebbe CSS e script
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'none'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
    },
  },
  // In HTTP i browser ignorano questi header (o segnalano un avviso): spettano a chi pubblica in HTTPS
  strictTransportSecurity: false,
  crossOriginOpenerPolicy: false,
  originAgentCluster: false,
};

/**
 * Crea l'applicazione con i suoi servizi. Non apre porte, così i test possono crearne più copie.
 * @param {object} [options]
 * @param {object} [options.timings] Tempi di gioco (vedi GameTable).
 * @returns {{app: import('express').Express, close: () => void}}
 */
function createApp({ timings = { turnMs: config.turnTimeoutMs } } = {}) {
  const statistics = new StatisticsModel();
  const tables = new TableService({ statistics, timings });
  const sessions = new SessionService({ onEnd: (session) => tables.leave(session.playerId) });

  const app = express();
  app.use(helmet(SECURITY_HEADERS));
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use(express.json({ limit: '10kb' }));
  app.use(loadSession(sessions));
  app.use('/api', apiRoutes({ sessions, tables, statistics }, config));
  app.use(pageRoutes());
  app.use(notFound);
  app.use(errorHandler);

  const close = () => {
    sessions.close();
    tables.close();
  };
  return { app, close };
}

/** Avvia il server e ne gestisce lo spegnimento ordinato (es. docker stop). */
function start() {
  const { app, close } = createApp();
  const server = app.listen(config.port, (err) => {
    if (err) throw err;
    console.log(`Server avviato sulla porta ${server.address().port}`);
  });
  const shutdown = () => {
    close();
    server.close();
    server.closeIdleConnections();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

if (require.main === module) start();

module.exports = { createApp };
