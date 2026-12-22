'use strict';

/**
 * Punto di ingresso dell'applicazione.
 * Configura Express, la sicurezza, i file statici, le rotte e la gestione errori.
 */

const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Header di sicurezza: la CSP di default di helmet consente solo risorse 'self' (nessuna CDN)
app.use(helmet());
app.disable('x-powered-by');

// Parsing del body con limiti di dimensione
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));

// File statici (CSS, JS client, Bootstrap locale in public/vendor)
app.use(express.static(path.join(__dirname, '..', 'public')));

// Rotte: registrare qui i router presenti in src/routes
// app.use('/esempio', require('./routes/esempioRoutes'));

app.use(notFound);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Server avviato sulla porta ${PORT}`);
});

module.exports = app;
