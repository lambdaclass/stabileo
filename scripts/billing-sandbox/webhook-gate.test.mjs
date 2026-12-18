// node --test scripts/billing-sandbox/webhook-gate.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { createHmac } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGate, PATH } from './webhook-gate.mjs';

const SECRET = 'pdl_ntfset_test_only_secret';

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

function send(port, { path = PATH, method = 'POST', body = '', headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path, method, headers: { 'content-type': 'application/json', ...headers } }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.end(body);
  });
}

const sign = (body, ts, secret = SECRET) => `ts=${ts};h1=${createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex')}`;

async function setup(extra = {}) {
  const received = [];
  const upstream = createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      received.push({ path: req.url, body: Buffer.concat(chunks).toString(), signature: req.headers['paddle-signature'], cookie: req.headers.cookie });
      res.writeHead(200).end('{}');
    });
  });
  const upPort = await listen(upstream);
  const dir = mkdtempSync(join(tmpdir(), 'gate-'));
  const logs = [];
  const gate = createGate({ secret: SECRET, upstream: `http://127.0.0.1:${upPort}`, offFile: join(dir, 'off'), log: (l) => logs.push(l), ...extra });
  const port = await listen(gate);
  const close = () => { gate.close(); upstream.close(); rmSync(dir, { recursive: true, force: true }); };
  return { port, received, logs, dir, close };
}

const event = JSON.stringify({ event_id: 'evt_01', event_type: 'transaction.completed', data: { id: 'txn_1' } });

test('a signed notification is forwarded byte for byte with only its signature', async () => {
  const g = await setup();
  const ts = Math.floor(Date.now() / 1000);
  assert.equal(await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts), cookie: 'session=x' } }), 200);
  assert.deepEqual(g.received, [{ path: PATH, body: event, signature: sign(event, ts), cookie: undefined }]);
  g.close();
});

test('anything else never reaches the backend', async () => {
  const g = await setup();
  const ts = Math.floor(Date.now() / 1000);
  assert.equal(await send(g.port, { path: '/api/v1/auth/me', method: 'GET' }), 404);
  assert.equal(await send(g.port, { path: '/api/v1/admin/billing/grants', body: event, headers: { 'paddle-signature': sign(event, ts) } }), 404);
  assert.equal(await send(g.port, { path: `${PATH}?x=1`, body: event, headers: { 'paddle-signature': sign(event, ts) } }), 404);
  assert.equal(await send(g.port, { method: 'GET' }), 405);
  assert.equal(await send(g.port, { body: event, headers: { 'content-type': 'text/plain', 'paddle-signature': sign(event, ts) } }), 415);
  assert.equal(await send(g.port, { body: event }), 401);
  assert.equal(await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts, 'pdl_ntfset_other') } }), 401);
  assert.equal(await send(g.port, { body: event + ' ', headers: { 'paddle-signature': sign(event, ts) } }), 401);
  assert.equal(await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts - 60) } }), 401);
  assert.equal(g.received.length, 0);
  g.close();
});

test('size and rate are capped', async () => {
  const g = await setup({ maxBytes: 64, perMinute: 2 });
  const ts = Math.floor(Date.now() / 1000);
  const big = JSON.stringify({ event_id: 'evt', pad: 'x'.repeat(200) });
  assert.equal(await send(g.port, { body: big, headers: { 'paddle-signature': sign(big, ts) } }), 413);
  const small = JSON.stringify({ event_id: 'e' });
  assert.equal(await send(g.port, { body: small, headers: { 'paddle-signature': sign(small, ts) } }), 200);
  assert.equal(await send(g.port, { body: small, headers: { 'paddle-signature': sign(small, ts) } }), 429);
  g.close();
});

test('the off file closes the gate at once', async () => {
  const g = await setup();
  writeFileSync(join(g.dir, 'off'), '');
  const ts = Math.floor(Date.now() / 1000);
  assert.equal(await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts) } }), 503);
  assert.equal(g.received.length, 0);
  g.close();
});

test('logs name the event and the outcome, never the body, a header or the secret', async () => {
  const g = await setup();
  const ts = Math.floor(Date.now() / 1000);
  await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts) } });
  await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts, 'pdl_ntfset_other') } });
  const text = g.logs.join('\n');
  assert.match(text, /"event_id":"evt_01"/);
  assert.match(text, /"outcome":"bad_signature"/);
  for (const secretish of [SECRET, 'txn_1', 'h1=', 'ts=']) assert.ok(!text.includes(secretish), secretish);
  g.close();
});

test('it refuses to start without a notification secret or with a remote upstream', () => {
  assert.throws(() => createGate({ secret: '' }));
  assert.throws(() => createGate({ secret: 'pdl_sdbx_apikey_x' }));
  assert.throws(() => createGate({ secret: SECRET, upstream: 'https://api.stabileo.com' }));
});
