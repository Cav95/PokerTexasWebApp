'use strict';

const path = require('node:path');
const { Router } = require('express');

const VIEWS_DIR = path.join(__dirname, '..', 'views');
/** Pagine riservate a chi ha già scelto un nickname. */
const PRIVATE_PAGES = Object.freeze(['lobby', 'table', 'statistics']);

/**
 * Pagine HTML. I nomi dei file sono costanti, mai ricavati dalla richiesta.
 * @returns {Router}
 */
function pageRoutes() {
  const router = Router();
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-cache');
    next();
  });
  router.get('/', (req, res) => {
    if (req.session) res.redirect('/lobby');
    else res.sendFile('login.html', { root: VIEWS_DIR });
  });
  router.get('/rules', (req, res) => res.sendFile('rules.html', { root: VIEWS_DIR }));
  for (const page of PRIVATE_PAGES) {
    router.get(`/${page}`, (req, res) => {
      if (req.session) res.sendFile(`${page}.html`, { root: VIEWS_DIR });
      else res.redirect('/');
    });
  }
  return router;
}

module.exports = pageRoutes;
