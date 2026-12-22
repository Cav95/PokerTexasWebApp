'use strict';

const { AppError } = require('../errors');
const { ACTIONS } = require('../models/game/PokerHand');
const { DIFFICULTIES } = require('../models/game/AiStrategy');

const NICKNAME_PATTERN = /^[\p{L}\p{N}](?:[\p{L}\p{N} _-]{0,14}[\p{L}\p{N}])$/u;
const TABLE_NAME_PATTERN = /^[\p{L}\p{N}](?:[\p{L}\p{N} _'-]{0,28}[\p{L}\p{N}])$/u;
/** Nomi riservati ai giocatori artificiali, per non poterli imitare. */
const RESERVED_NICKNAME = /^cpu\b/i;

const LIMITS = Object.freeze({ minPlayers: 2, maxPlayers: 4, minChips: 1_000, maxChips: 1_000_000 });

/**
 * Crea un middleware che sostituisce req.body con la sua versione validata.
 * @param {(body: object) => object} parse
 * @returns {import('express').RequestHandler}
 */
function validateBody(parse) {
  return (req, res, next) => {
    const isObject = req.body !== null && typeof req.body === 'object';
    req.body = parse(isObject ? req.body : {});
    next();
  };
}

/**
 * @param {unknown} value
 * @param {RegExp} pattern
 * @param {string} message
 * @returns {string} Testo normalizzato, senza spazi ripetuti.
 */
function parseText(value, pattern, message) {
  const text = typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g, ' ') : '';
  if (!pattern.test(text)) throw new AppError(400, message);
  return text;
}

/**
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @param {string} label
 * @returns {number}
 */
function parseInteger(value, min, max, label) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new AppError(400, `${label}: inserisci un numero tra ${min} e ${max}`);
  }
  return value;
}

/** @param {object} body */
function parseLogin(body) {
  const message = 'Il nickname deve avere da 2 a 16 caratteri: lettere, numeri, spazi, trattini';
  const nickname = parseText(body.nickname, NICKNAME_PATTERN, message);
  if (RESERVED_NICKNAME.test(nickname)) throw new AppError(400, 'Questo nickname è riservato');
  return { nickname };
}

/** @param {object} body */
function parseTable(body) {
  const { aiDifficulty = null } = body;
  if (aiDifficulty !== null && !Object.hasOwn(DIFFICULTIES, aiDifficulty)) {
    throw new AppError(400, 'Difficoltà non valida');
  }
  return {
    name: parseText(
      body.name,
      TABLE_NAME_PATTERN,
      'Il nome del tavolo deve avere da 2 a 30 lettere o numeri',
    ),
    maxPlayers: parseInteger(body.maxPlayers, LIMITS.minPlayers, LIMITS.maxPlayers, 'Giocatori'),
    initialChips: parseInteger(body.initialChips, LIMITS.minChips, LIMITS.maxChips, 'Fiches iniziali'),
    aiDifficulty,
  };
}

/** @param {object} body */
function parseAction(body) {
  if (!ACTIONS.includes(body.action)) throw new AppError(400, 'Azione non valida');
  return {
    action: body.action,
    turnId: parseInteger(body.turnId, 0, Number.MAX_SAFE_INTEGER, 'Turno'),
    raiseTo:
      body.action === 'RAISE'
        ? parseInteger(body.raiseTo, 1, LIMITS.maxPlayers * LIMITS.maxChips, 'Rilancio')
        : undefined,
  };
}

module.exports = { validateBody, parseLogin, parseTable, parseAction };
