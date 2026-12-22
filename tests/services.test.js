'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const SessionService = require('../src/services/SessionService');
const { rateLimit } = require('../src/middleware/rateLimit');

let tmpDir;
let StatisticsModel;

before(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'poker-stats-'));
  process.env.DATA_DIR = tmpDir;
  StatisticsModel = require('../src/models/StatisticsModel');
});

after(() => fs.rm(tmpDir, { recursive: true, force: true }));

test('le sessioni inattive scadono e liberano il nickname', (t) => {
  let now = 0;
  const ended = [];
  const sessions = new SessionService({ now: () => now, onEnd: (s) => ended.push(s.nickname) });
  t.after(() => sessions.close());
  const { token } = sessions.create('Anna');
  assert.throws(() => sessions.create('ANNA'), /già in uso/);
  now = 29 * 60_000;
  assert.ok(sessions.touch(token));
  now += 31 * 60_000;
  assert.equal(sessions.touch(token), null);
  sessions.create('Anna');
  assert.deepEqual(ended, ['Anna']);
});

test('le statistiche si sommano anche con salvataggi simultanei', async () => {
  const model = new StatisticsModel();
  await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      model.add(i % 2 ? 'Anna' : 'anna', {
        handsPlayed: 1,
        handsWon: i % 2,
        biggestWin: i * 100,
        bestCombination: i === 5 ? 'FLUSH' : 'PAIR',
      }),
    ),
  );
  const stats = await model.find('ANNA');
  assert.equal(stats.handsPlayed, 20);
  assert.equal(stats.handWinRate, 0.5);
  assert.equal(stats.biggestWin, 1900);
  assert.equal(stats.bestCombination, 'FLUSH');
  assert.equal((await model.repository.findAll()).length, 1);
  await assert.rejects(model.add('Anna', { handsPlayed: -1 }));
});

test('il limite di richieste blocca solo chi lo supera', () => {
  const limiter = rateLimit({ max: 2 });
  const call = (ip) => limiter({ ip }, {}, () => {});
  call('a');
  call('a');
  assert.throws(() => call('a'), /Troppe richieste/);
  assert.doesNotThrow(() => call('b'));
});
