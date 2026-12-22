'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let tmpDir;
let JsonRepository;

before(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'jsonrepo-'));
  process.env.DATA_DIR = tmpDir;
  JsonRepository = require('../src/models/JsonRepository');
});

after(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

test('crea, legge, aggiorna ed elimina un documento', async () => {
  const repo = new JsonRepository('prova');
  assert.deepEqual(await repo.findAll(), []);

  const doc = await repo.create({ nome: 'Mario' });
  assert.ok(doc.id);
  assert.equal((await repo.findById(doc.id)).nome, 'Mario');

  const updated = await repo.update(doc.id, { nome: 'Luigi', id: 'hack' });
  assert.equal(updated.nome, 'Luigi');
  assert.equal(updated.id, doc.id);

  assert.equal(await repo.delete(doc.id), true);
  assert.deepEqual(await repo.findAll(), []);
});

test('le scritture concorrenti non perdono dati', async () => {
  const repo = new JsonRepository('concorrenza');
  await Promise.all(Array.from({ length: 20 }, (_, i) => repo.create({ n: i })));
  assert.equal((await repo.findAll()).length, 20);
});

test('rifiuta nomi di collezione non validi', () => {
  assert.throws(() => new JsonRepository('../etc/passwd'));
});
