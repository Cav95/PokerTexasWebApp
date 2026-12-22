'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PokerHand, IllegalActionError } = require('../src/models/game/PokerHand');
const { AiStrategy, DIFFICULTIES } = require('../src/models/game/AiStrategy');
const { uncalledBet, buildPots } = require('../src/models/game/pots');
const { Deck } = require('../src/models/game/Deck');
const { stackedDeck } = require('./helpers');

const BOARD = '2C 7D 9H JS 3C';

/** Crea una mano con giocatori a, b, c, d; a è il piccolo buio. */
function createHand(chips, deckText) {
  const players = chips.map((amount, i) => ({ id: 'abcd'[i], chips: amount }));
  const deck = deckText ? stackedDeck(`${deckText} ${BOARD}`) : undefined;
  return new PokerHand({ players, smallBlindIndex: 0, minBet: 100, deck });
}

/** Avanza fino alla fine quando non servono altre puntate. */
function runOut(hand) {
  while (!hand.result) hand.advance();
}

const chipsOf = (hand) => Object.fromEntries(hand.players.map((p) => [p.id, p.chips]));

test('il mazzo contiene 52 carte diverse', () => {
  const codes = new Deck().draw(52).map((c) => `${c.suit}${c.value}`);
  assert.equal(new Set(codes).size, 52);
});

test('paga i bui e inizia chi segue il grande buio', () => {
  const hand = createHand([1000, 1000, 1000, 1000]);
  assert.deepEqual(chipsOf(hand), { a: 950, b: 900, c: 1000, d: 1000 });
  assert.equal(hand.pot, 150);
  assert.equal(hand.currentPlayer.id, 'c');
});

test('dopo i call il grande buio può ancora parlare; dal flop inizia il piccolo buio', () => {
  const hand = createHand([1000, 1000, 1000]);
  hand.act('c', 'CALL');
  hand.act('a', 'CALL');
  assert.equal(hand.currentPlayer.id, 'b');
  assert.equal(hand.legalActions().canCheck, true);
  hand.act('b', 'CHECK');
  assert.equal(hand.currentPlayer, null);
  hand.advance();
  assert.equal(hand.phase, 'FLOP');
  assert.equal(hand.communityCards.length, 3);
  assert.equal(hand.currentPlayer.id, 'a');
});

test('un rilancio riapre il giro di puntate', () => {
  const hand = createHand([1000, 1000, 1000]);
  hand.act('c', 'RAISE', 300);
  hand.act('a', 'CALL');
  hand.act('b', 'RAISE', 500);
  assert.equal(hand.currentPlayer.id, 'c');
  hand.act('c', 'CALL');
  hand.act('a', 'CALL');
  assert.equal(hand.currentPlayer, null);
  assert.equal(hand.pot, 1500);
});

test('rifiuta le azioni non valide senza modificare lo stato', () => {
  const hand = createHand([1000, 1000, 1000]);
  const before = JSON.stringify(hand.players);
  assert.throws(() => hand.act('a', 'CALL'), IllegalActionError);
  assert.throws(() => hand.act('c', 'CHECK'), IllegalActionError);
  assert.throws(() => hand.act('c', 'RUBA'), IllegalActionError);
  for (const amount of [undefined, 199, 250.5, NaN, -100, 1001, '300']) {
    assert.throws(() => hand.act('c', 'RAISE', amount), IllegalActionError);
  }
  assert.equal(JSON.stringify(hand.players), before);
  assert.equal(hand.currentPlayer.id, 'c');
});

test('se tutti abbandonano vince l’ultimo rimasto, senza showdown', () => {
  const hand = createHand([1000, 1000, 1000]);
  hand.act('c', 'FOLD');
  hand.act('a', 'FOLD');
  assert.equal(hand.result.isShowdown, false);
  assert.deepEqual(hand.result.winners, [{ id: 'b', amount: 100 }]);
  assert.deepEqual(chipsOf(hand), { a: 950, b: 1050, c: 1000 });
});

test('allo showdown vince la mano migliore', () => {
  const hand = createHand([1000, 1000], 'AH AD KH KD');
  hand.act('a', 'ALL_IN');
  hand.act('b', 'CALL');
  runOut(hand);
  assert.equal(hand.communityCards.length, 5);
  assert.deepEqual(chipsOf(hand), { a: 2000, b: 0 });
});

test('in caso di parità il piatto si divide', () => {
  const hand = createHand([1000, 1000, 1000], 'AH KD AD KH 4H 5D');
  hand.act('c', 'CALL');
  hand.act('a', 'CALL');
  hand.act('b', 'CHECK');
  hand.advance();
  hand.act('a', 'RAISE', 101);
  hand.act('b', 'CALL');
  hand.act('c', 'FOLD');
  hand.advance();
  while (!hand.result) {
    hand.act('a', 'CHECK');
    hand.act('b', 'CHECK');
    hand.advance();
  }
  assert.deepEqual(chipsOf(hand), { a: 1050, b: 1050, c: 900 });
});

test('la fiche indivisibile va al primo vincitore dopo il piccolo buio', () => {
  const hand = new PokerHand({
    players: ['a', 'b', 'c'].map((id) => ({ id, chips: 1000 })),
    smallBlindIndex: 0,
    minBet: 111,
    deck: stackedDeck(`4H 5D AH KD AD KH ${BOARD}`),
  });
  hand.act('c', 'ALL_IN');
  hand.act('a', 'FOLD');
  hand.act('b', 'CALL');
  runOut(hand);
  // Piatto 2055: 1028 a b, 1027 a c
  assert.deepEqual(chipsOf(hand), { a: 945, b: 1028, c: 1027 });
});

test('chi è all-in con poche fiches vince solo la sua parte (piatti secondari)', () => {
  // a ha la mano migliore ma solo 200 fiches; b batte c nel piatto secondario
  const hand = createHand([200, 1000, 1000], 'AH AD KH KD QH QD');
  hand.act('c', 'ALL_IN');
  hand.act('a', 'ALL_IN');
  hand.act('b', 'ALL_IN');
  runOut(hand);
  assert.deepEqual(chipsOf(hand), { a: 600, b: 1600, c: 0 });
});

test('la puntata non coperta viene restituita e non conta come vincita', () => {
  const hand = createHand([1000, 300], 'KH KD AH AD');
  hand.act('a', 'ALL_IN');
  hand.act('b', 'CALL');
  runOut(hand);
  assert.deepEqual(chipsOf(hand), { a: 700, b: 600 });
  assert.deepEqual(hand.result.winners, [{ id: 'b', amount: 600 }]);
});

test('un all-in inferiore al rilancio minimo non riapre il rilancio a chi ha già agito', () => {
  const hand = createHand([1000, 250, 1000]);
  hand.act('c', 'RAISE', 200);
  hand.act('a', 'CALL');
  hand.act('b', 'ALL_IN');
  const legal = hand.legalActions();
  assert.equal(hand.currentPlayer.id, 'c');
  assert.equal(legal.toCall, 50);
  assert.equal(legal.canRaise, false);
  assert.equal(legal.canAllIn, false);
  assert.throws(() => hand.act('c', 'ALL_IN'), IllegalActionError);
});

test('se tutti gli avversari sono all-in non si può puntare oltre', () => {
  const hand = createHand([1000, 300]);
  hand.act('a', 'CALL');
  hand.act('b', 'ALL_IN');
  assert.equal(hand.legalActions().canRaise, false);
  hand.act('a', 'CALL');
  assert.equal(hand.currentPlayer, null);
});

test('un grande buio all-in già coperto dal piccolo buio porta allo showdown', () => {
  const hand = createHand([1000, 30]);
  assert.equal(hand.currentPlayer, null);
  runOut(hand);
  assert.equal(chipsOf(hand).a + chipsOf(hand).b, 1030);
});

test('chi abbandona il tavolo fuori turno viene ritirato e il turno non cambia', () => {
  const hand = createHand([1000, 1000, 1000]);
  hand.forceFold('a');
  assert.equal(hand.currentPlayer.id, 'c');
  hand.act('c', 'CALL');
  assert.equal(hand.currentPlayer.id, 'b');
  hand.forceFold('c');
  assert.deepEqual(hand.result.winners, [{ id: 'b', amount: 250 }]);
});

test('se i due bui lasciano il tavolo, il piatto va a chi resta anche se non ha puntato', () => {
  const hand = createHand([1000, 1000, 1000]);
  hand.forceFold('a');
  hand.forceFold('b');
  assert.deepEqual(hand.result.winners, [{ id: 'c', amount: 150 }]);
  assert.deepEqual(chipsOf(hand), { a: 950, b: 900, c: 1150 });
});

test('i piatti contano le fiches di chi ha abbandonato', () => {
  const players = [
    { id: 'a', totalBet: 500, folded: true },
    { id: 'b', totalBet: 300, folded: false },
    { id: 'c', totalBet: 100, folded: false },
  ];
  assert.equal(uncalledBet(players), null);
  assert.deepEqual(buildPots(players), [
    { amount: 300, eligible: ['b', 'c'] },
    { amount: 600, eligible: ['b'] },
  ]);
});

test('partite casuali tra CPU: le fiches si conservano e ogni mano termina', () => {
  const strategies = Object.keys(DIFFICULTIES).map((difficulty) => new AiStrategy(difficulty));
  for (let game = 0; game < 300; game++) {
    let players = ['a', 'b', 'c', 'd'].slice(0, 2 + (game % 3)).map((id) => ({ id, chips: 1000 + game }));
    const total = players.reduce((sum, p) => sum + p.chips, 0);
    for (let round = 0; players.length > 1 && round < 500; round++) {
      const hand = new PokerHand({ players, smallBlindIndex: round % players.length, minBet: 100 });
      for (let steps = 0; !hand.result; steps++) {
        assert.ok(steps < 500, 'mano infinita');
        if (Math.random() < 0.01) hand.forceFold(hand.players[steps % players.length].id);
        else if (hand.currentPlayer) {
          const { action, raiseTo } = strategies[game % 3].decide(hand);
          hand.act(hand.currentPlayer.id, action, raiseTo);
        } else hand.advance();
        assert.ok(hand.players.every((p) => p.chips >= 0 && Number.isInteger(p.chips)));
      }
      assert.equal(
        hand.players.reduce((sum, p) => sum + p.chips, 0),
        total,
      );
      players = players.map(({ id }) => ({ id, chips: hand.getPlayer(id).chips })).filter((p) => p.chips > 0);
    }
  }
});

test('la CPU rilancia, passa, vede o abbandona in base alla probabilità', () => {
  const hand = createHand([1000, 1000, 1000], '4H 5D KH KD AH 8D');
  assert.deepEqual(new AiStrategy('EASY', () => 0).decide(hand), { action: 'RAISE', raiseTo: 200 });
  assert.deepEqual(new AiStrategy('HARD', () => 0).decide(hand), { action: 'RAISE', raiseTo: 300 });
  assert.deepEqual(new AiStrategy('EASY', () => 0.5).decide(hand), { action: 'CALL' });
  assert.deepEqual(new AiStrategy('EASY', () => 0.99).decide(hand), { action: 'FOLD' });
  hand.act('c', 'CALL');
  hand.act('a', 'CALL');
  assert.deepEqual(new AiStrategy('EASY', () => 0.99).decide(hand), { action: 'CHECK' });
});
