'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { HandEvaluator } = require('../src/models/game/HandEvaluator');
const { cards } = require('./helpers');

const evaluate = (text) => HandEvaluator.evaluate(cards(text));
const compare = (a, b) => Math.sign(HandEvaluator.compare(evaluate(a), evaluate(b)));

const EXAMPLES = {
  ROYAL_FLUSH: 'AH KH QH JH TH 2C 3D',
  STRAIGHT_FLUSH: '9H 8H 7H 6H 5H AH 2C',
  POKER: '9H 9C 9D 9S KH KC 2D',
  FULL_HOUSE: '9H 9C 9D KS KH 2C 3D',
  FLUSH: 'AH JH 9H 4H 2H KC KD',
  STRAIGHT: '9H 8C 7D 6S 5H KC KD',
  TRIS: '9H 9C 9D KS QH 2C 3D',
  TWO_PAIRS: '9H 9C KD KS QH 2C 3D',
  PAIR: '9H 9C KD JS QH 2C 3D',
  HIGH_CARD: 'AH QC 9D 7S 5H 3C 2D',
};

for (const [type, text] of Object.entries(EXAMPLES)) {
  test(`riconosce ${type}`, () => assert.equal(evaluate(text).type, type));
}

test('le combinazioni sono in ordine di forza, con il full sopra il colore', () => {
  const texts = Object.values(EXAMPLES);
  for (let i = 1; i < texts.length; i++) assert.equal(compare(texts[i - 1], texts[i]), 1);
});

test('l’asso vale 1 nella scala minima, che è la più bassa', () => {
  assert.equal(evaluate('AH 2C 3D 4S 5H KC KD').type, 'STRAIGHT');
  assert.equal(compare('AH 2C 3D 4S 5H', '2H 3C 4D 5S 6H'), -1);
  assert.equal(evaluate('AH 2H 3H 4H 5H KC KD').type, 'STRAIGHT_FLUSH');
});

test('la scala non gira oltre l’asso', () => {
  assert.equal(evaluate('QH KC AD 2S 3H').type, 'HIGH_CARD');
});

test('tra due tris forma il full con il più alto', () => {
  const result = evaluate('9H 9C 9D KS KH KC 3D');
  assert.equal(result.type, 'FULL_HOUSE');
  assert.deepEqual(result.score.slice(1), [13, 9]);
});

test('con tre coppie conta il kicker più alto, anche se fa parte della terza coppia', () => {
  assert.deepEqual(evaluate('KH KC 9D 9S 5H 5C 2D').score.slice(1), [13, 9, 5]);
});

test('gli spareggi usano i kicker', () => {
  assert.equal(compare('9H 9C AD 5S 3H', '9D 9S KD QS JH'), 1);
  assert.equal(compare('9H 9C AD KS 3H', '9D 9S AC QS JH'), 1);
});

test('mani di pari valore con semi diversi sono pari', () => {
  assert.equal(compare('AH KC QD JS TH', 'AD KS QH JC TD'), 0);
});

test('valuta anche le sole due carte del pre-flop', () => {
  assert.equal(evaluate('9H 9C').type, 'PAIR');
  assert.equal(evaluate('AH 9C').type, 'HIGH_CARD');
});
