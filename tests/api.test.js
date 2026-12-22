'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const TABLE = { name: 'Tavolo', maxPlayers: 2, initialChips: 1000, aiDifficulty: null };

let tmpDir;
let service;
let server;
let baseUrl;

before(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'poker-api-'));
  process.env.DATA_DIR = tmpDir;
  service = require('../src/app').createApp({ timings: { phaseMs: 5, handEndMs: 50 } });
  server = service.app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  service.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await fs.rm(tmpDir, { recursive: true, force: true });
});

/** Client minimo che conserva cookie e token CSRF come farebbe il browser. */
class Client {
  async request(method, url, body, headers = {}) {
    const response = await fetch(baseUrl + url, {
      method,
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        ...(this.cookie && { Cookie: this.cookie }),
        ...(this.csrf && { 'X-CSRF-Token': this.csrf }),
        ...headers,
      },
      body: body && JSON.stringify(body),
    });
    const text = await response.text();
    const isJson = response.headers.get('content-type')?.includes('json');
    return { status: response.status, headers: response.headers, body: isJson ? JSON.parse(text) : text };
  }

  async login(nickname) {
    const response = await this.request('POST', '/api/session', { nickname });
    assert.equal(response.status, 201);
    this.setCookie = response.headers.get('set-cookie');
    this.cookie = this.setCookie.split(';')[0];
    this.csrf = response.body.csrfToken;
    return this;
  }

  /** Apre il flusso del tavolo e tiene aggiornato this.state. */
  async watch(tableId) {
    const response = await fetch(`${baseUrl}/api/tables/${tableId}/events`, {
      headers: { Cookie: this.cookie },
    });
    assert.equal(response.status, 200);
    this.reading = (async () => {
      let buffer = '';
      for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
        buffer += chunk;
        const messages = buffer.split('\n\n');
        buffer = messages.pop();
        for (const message of messages) {
          if (message.startsWith('data: ')) this.state = JSON.parse(message.slice(6));
          if (message.startsWith('event: closed')) this.closed = true;
        }
      }
    })().catch(() => {});
  }
}

/** Attende una condizione, con un limite di tempo. */
async function waitFor(condition) {
  for (let i = 0; i < 300; i++) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(`Condizione non raggiunta: ${condition}`);
}

test('gli header di sicurezza consentono solo risorse locali e funzionano in HTTP', async () => {
  const { headers } = await new Client().request('GET', '/');
  const csp = headers.get('content-security-policy');
  assert.match(csp, /default-src 'self'/);
  assert.doesNotMatch(csp, /https:|unsafe|upgrade-insecure-requests/);
  assert.equal(headers.get('x-powered-by'), null);
});

test('senza nickname le pagine rimandano all’accesso e le API rispondono 401', async () => {
  const client = new Client();
  assert.equal((await client.request('GET', '/lobby')).headers.get('location'), '/');
  assert.equal((await client.request('GET', '/api/tables')).status, 401);
});

test('valida il nickname e impedisce i doppioni', async () => {
  const client = new Client();
  for (const nickname of ['', 'a', '<b>x</b>', 'x'.repeat(17), 'CPU 1', 42, null, { a: 1 }]) {
    assert.equal((await client.request('POST', '/api/session', { nickname })).status, 400);
  }
  await client.login('Élodie');
  assert.match(client.setCookie, /HttpOnly/);
  assert.match(client.setCookie, /SameSite=Strict/);
  assert.equal((await new Client().request('POST', '/api/session', { nickname: 'éLODIE' })).status, 409);
  assert.equal((await client.request('DELETE', '/api/session')).status, 204);
  await new Client().login('Élodie');
});

test('rifiuta richieste senza token CSRF o provenienti da altri siti', async () => {
  const client = await new Client().login('Csrf');
  const wrongToken = await client.request('POST', '/api/tables', TABLE, { 'X-CSRF-Token': 'x' });
  assert.equal(wrongToken.status, 403);
  const wrongOrigin = await client.request('POST', '/api/tables', TABLE, { Origin: 'http://altro.sito' });
  assert.equal(wrongOrigin.status, 403);
});

test('valida i dati del tavolo', async () => {
  const client = await new Client().login('Validazione');
  const invalid = [
    { maxPlayers: 5 },
    { maxPlayers: 1 },
    { initialChips: 999 },
    { initialChips: '1000' },
    { aiDifficulty: 'constructor' },
    { name: '<script>' },
  ];
  for (const change of invalid) {
    const response = await client.request('POST', '/api/tables', { ...TABLE, ...change });
    assert.equal(response.status, 400, JSON.stringify(change));
  }
});

test('un JSON errato non espone dettagli interni', async () => {
  const consoleError = console.error;
  console.error = () => {};
  const response = await fetch(`${baseUrl}/api/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  });
  console.error = consoleError;
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Richiesta non valida' });
});

test('due giocatori completano una mano e le statistiche vengono salvate', async () => {
  const [anna, luca, estraneo] = await Promise.all(
    ['Anna', 'Luca', 'Estraneo'].map((name) => new Client().login(name)),
  );
  const { body } = await anna.request('POST', '/api/tables', TABLE);
  const url = `/api/tables/${body.id}`;
  assert.equal((await luca.request('POST', `${url}/join`)).status, 204);
  assert.equal((await estraneo.request('POST', `${url}/join`)).status, 409);
  assert.equal((await estraneo.request('GET', `${url}/events`)).status, 403);
  await anna.watch(body.id);
  await luca.watch(body.id);
  assert.equal((await luca.request('POST', `${url}/start`)).status, 403);
  assert.equal((await anna.request('POST', `${url}/start`)).status, 204);
  await waitFor(() => anna.state.status === 'PLAYING' && luca.state?.status === 'PLAYING');

  const [active, waiting] = anna.state.actions ? [anna, luca] : [luca, anna];
  const move = (client, action) =>
    client.request('POST', `${url}/actions`, { action, turnId: client.state.turnId });
  assert.equal((await move(waiting, 'CHECK')).status, 400);
  assert.equal((await move(active, 'FOLD')).status, 204);
  await waitFor(() => active.state.hand.result);
  assert.equal(active.state.hand.result.winners[0].id, waiting.state.youId);

  const stats = await waiting.request('GET', '/api/statistics');
  assert.equal(stats.body.handsWon, 1);
  assert.equal(stats.body.biggestWin, 100);
  assert.equal(stats.body.gamesPlayed, 1);

  // Quando l'ultimo si alza il tavolo sparisce e il flusso si chiude senza errori
  assert.equal((await anna.request('POST', `${url}/leave`)).status, 204);
  assert.equal((await luca.request('POST', `${url}/leave`)).status, 204);
  await Promise.all([anna.reading, luca.reading]);
  assert.ok(anna.closed && luca.closed);
  assert.equal((await luca.request('GET', '/api/tables')).body.tables.length, 0);
});

test('le statistiche si possono azzerare', async () => {
  const client = await new Client().login('Reset');
  assert.equal((await client.request('DELETE', '/api/statistics')).status, 204);
  assert.equal((await client.request('GET', '/api/statistics')).body.handsPlayed, 0);
});
