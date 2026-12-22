'use strict';

const { test, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const GameTable = require('../src/services/GameTable');

const TIMINGS = { turnMs: 30_000, disconnectedTurnMs: 10_000, aiMs: 10, phaseMs: 10, handEndMs: 10 };

beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'] }));
afterEach(() => mock.timers.reset());

/** Crea un tavolo con persone collegate chiamate p1, p2, ... */
function createTable(humans, options = {}) {
  const table = new GameTable({
    name: 'Prova',
    maxPlayers: 4,
    initialChips: 1000,
    aiDifficulty: null,
    timings: TIMINGS,
    ...options,
  });
  for (let n = 1; n <= humans; n++) {
    table.join(`p${n}`, `Giocatore ${n}`);
    table.connect(`p${n}`);
  }
  return table;
}

/** Fa agire il giocatore di turno. */
function actCurrent(table, action) {
  table.act(table.hand.currentPlayer.id, { action, turnId: table.turnId });
}

test('accetta al massimo quattro giocatori', () => {
  const table = createTable(4);
  assert.throws(() => table.join('p5', 'Quinto'), /al completo/);
});

test('solo chi gestisce il tavolo avvia la partita, con almeno due giocatori', () => {
  const table = createTable(1);
  assert.throws(() => table.start('p1'), /almeno due/);
  table.join('p2', 'Giocatore 2');
  assert.throws(() => table.start('p2'), /Solo chi gestisce/);
  table.start('p1');
  assert.equal(table.status, 'PLAYING');
  assert.throws(() => table.join('p3', 'Giocatore 3'), /già iniziata/);
});

test('la CPU occupa i posti liberi', () => {
  const table = createTable(2, { aiDifficulty: 'EASY' });
  table.start('p1');
  assert.deepEqual(
    table.players.map((p) => p.isAi),
    [false, false, true, true],
  );
});

test('non rivela mai le carte altrui prima dello showdown', () => {
  const table = createTable(3);
  table.start('p1');
  const view = table.viewFor('p1');
  assert.equal(view.players[0].cards.length, 2);
  assert.equal(view.players[1].cards, null);
  const secret = table.hand.getPlayer('p2').cards.map((c) => `${c.suit}_${c.value}`);
  assert.ok(secret.every((code) => !JSON.stringify(view).includes(code)));

  actCurrent(table, 'FOLD');
  actCurrent(table, 'FOLD');
  assert.ok(table.hand.result);
  const winnerId = table.hand.result.winners[0].id;
  const loserId = winnerId === 'p1' ? 'p2' : 'p1';
  assert.equal(table.viewFor(loserId).players.find((p) => p.id === winnerId).cards, null);
});

test('allo showdown mostra le carte di chi è ancora in gioco', () => {
  const table = createTable(2);
  table.start('p1');
  actCurrent(table, 'ALL_IN');
  actCurrent(table, 'CALL');
  for (let i = 0; i < 4; i++) mock.timers.tick(TIMINGS.phaseMs);
  const view = table.viewFor('p1');
  assert.equal(view.hand.result.isShowdown, true);
  assert.equal(view.players[1].cards.length, 2);
});

test('allo scadere del tempo passa o abbandona al posto del giocatore', () => {
  const table = createTable(3);
  table.start('p1');
  const slow = table.hand.currentPlayer.id;
  mock.timers.tick(TIMINGS.turnMs - 1);
  assert.equal(table.hand.currentPlayer.id, slow);
  mock.timers.tick(1);
  assert.equal(table.hand.getPlayer(slow).folded, true);
});

test('un clic riferito a un turno già passato viene rifiutato', () => {
  const table = createTable(2);
  table.start('p1');
  const oldTurn = table.turnId;
  actCurrent(table, 'CALL');
  assert.throws(
    () => table.act(table.hand.currentPlayer.id, { action: 'CHECK', turnId: oldTurn }),
    /già passato/,
  );
});

test('chi si alza fuori turno non cambia il tempo del giocatore di turno', () => {
  const table = createTable(3);
  table.start('p1');
  const { deadline } = table;
  mock.timers.tick(5000);
  const other = table.players.find((p) => p.id !== table.hand.currentPlayer.id);
  table.leave(other.id);
  assert.equal(table.deadline, deadline);
});

test('se resta una sola persona vince la partita e si può rigiocare', () => {
  const table = createTable(2);
  const winners = [];
  table.on('gameEnd', (nickname) => winners.push(nickname));
  table.start('p1');
  table.leave('p1');
  mock.timers.tick(TIMINGS.handEndMs);
  assert.equal(table.status, 'FINISHED');
  assert.deepEqual(winners, ['Giocatore 2']);
  table.rematch('p2');
  assert.equal(table.status, 'WAITING');
  assert.deepEqual(
    table.players.map((p) => [p.id, p.chips]),
    [['p2', 1000]],
  );
});

test('una partita completa con la CPU arriva alla fine e conserva le fiches', () => {
  const table = createTable(2, { aiDifficulty: 'HARD' });
  let hands = 0;
  table.on('handEnd', () => {
    hands++;
    const chips = table.players.reduce((sum, p) => sum + p.chips, 0);
    assert.equal(chips, 4000);
  });
  table.start('p1');
  for (let i = 0; table.status === 'PLAYING' && i < 20_000; i++) {
    const current = table.hand.currentPlayer;
    if (current && table.humans.some((p) => p.id === current.id)) {
      actCurrent(table, table.hand.legalActions().canCheck ? 'CHECK' : 'CALL');
    } else mock.timers.tick(10);
  }
  assert.equal(table.status, 'FINISHED');
  assert.ok(hands > 0 && table.winnerName);
});
