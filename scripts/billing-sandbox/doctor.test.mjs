// node --test scripts/billing-sandbox/doctor.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localChecks, onlineChecks, REQUIRED_EVENTS, webhookUrlProblem } from './doctor.mjs';

const good = {
  STABILEO_SANDBOX_READY: '1',
  PADDLE_API_KEY: 'pdl_sdbx_apikey_fictitious',
  PADDLE_CLIENT_TOKEN: 'test_fictitious',
  PADDLE_WEBHOOK_SECRET: 'pdl_ntfset_fictitious',
  PADDLE_NOTIFICATION_SETTING_ID: 'ntfset_fictitious',
  PADDLE_ENVIRONMENT: 'sandbox',
  BILLING_PROVIDER: 'paddle',
  INST: '7',
  GATE_OFF_FILE: '/nonexistent/off',
  STABILEO_INST_REGISTRY: '/nonexistent/instances',
  PADDLE_WEBHOOK_URL: 'https://fictitious-tunnel.trycloudflare.com/api/v1/billing/webhooks/paddle',
};

const fails = (rows) => rows.filter(([s]) => s === 'FAIL').map(([, l]) => l);

test('a complete sandbox set-up passes the local checks', () => {
  assert.deepEqual(fails(localChecks(good)), []);
});

test('each missing or wrong piece fails on its own line, and no line carries a value', () => {
  const cases = [
    { STABILEO_SANDBOX_READY: undefined },
    { PADDLE_API_KEY: 'pdl_live_apikey_x' },
    { PADDLE_CLIENT_TOKEN: 'live_x' },
    { PADDLE_WEBHOOK_SECRET: 'whsec_x' },
    { PADDLE_NOTIFICATION_SETTING_ID: undefined },
    { PADDLE_ENVIRONMENT: 'production' },
    { BILLING_PROVIDER: 'simulated' },
    { BIND: 'all' },
    { DEV_DB: 'stabileo_dev_7' },
    { DATABASE_URL: 'postgres://staging.example/db' },
    { PADDLE_WEBHOOK_URL: undefined },
    { PADDLE_WEBHOOK_URL: 'http://fictitious-tunnel.trycloudflare.com/api/v1/billing/webhooks/paddle' },
  ];
  for (const change of cases) {
    const rows = localChecks({ ...good, ...change });
    assert.ok(fails(rows).length >= 1, JSON.stringify(change));
    const text = rows.map(([, l]) => l).join('\n');
    for (const value of Object.values({ ...good, ...change })) {
      if (typeof value === 'string' && /^(pdl_|test_|ntfset_|whsec_|live_|postgres:)/.test(value)) assert.ok(!text.includes(value), value);
    }
  }
});

function fakePaddle(setting) {
  const server = createServer((req, res) => {
    const ok = req.headers.authorization === `Bearer ${good.PADDLE_API_KEY}` && req.url === `/notification-settings/${good.PADDLE_NOTIFICATION_SETTING_ID}`;
    res.writeHead(ok ? 200 : 403, { 'content-type': 'application/json' });
    res.end(JSON.stringify(ok ? { data: setting } : { error: { code: 'forbidden' } }));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` })));
}

const destination = {
  id: good.PADDLE_NOTIFICATION_SETTING_ID,
  active: true,
  type: 'url',
  destination: good.PADDLE_WEBHOOK_URL,
  endpoint_secret_key: good.PADDLE_WEBHOOK_SECRET,
  api_version: 1,
  traffic_source: 'all',
  include_sensitive_fields: false,
  subscribed_events: REQUIRED_EVENTS.map((name) => ({ name, description: '', group: '', available_versions: [1] })),
};

test('online: the key is accepted and the secret is the destination\'s own', async () => {
  const { server, base } = await fakePaddle(destination);
  assert.deepEqual(fails(await onlineChecks({ ...good, PADDLE_API_BASE: base })), []);
  server.close();
});

test('online: another destination\'s secret, an inactive one, another path or a rejected key all fail', async () => {
  for (const [setting, env] of [
    [{ ...destination, endpoint_secret_key: 'pdl_ntfset_someone_else' }, {}],
    [{ ...destination, active: false }, {}],
    [{ ...destination, destination: 'https://fictitious-tunnel.trycloudflare.com/api/v1/auth/me' }, {}],
    [{ ...destination, destination: 'http://fictitious-tunnel.trycloudflare.com/api/v1/billing/webhooks/paddle' }, {}],
    [{ ...destination, destination: 'https://evil.example.com/api/v1/billing/webhooks/paddle' }, {}],
    [{ ...destination, destination: 'http://evil.example.com/api/v1/billing/webhooks/paddle' }, {}],
    [{ ...destination, destination: 'https://fictitious-tunnel.trycloudflare.com:8443/api/v1/billing/webhooks/paddle' }, {}],
    [{ ...destination, destination: 'https://fictitious-tunnel.trycloudflare.com/api/v1/billing/webhooks/paddle?x=1' }, {}],
    [{ ...destination, type: 'email' }, {}],
    [{ ...destination, api_version: 2 }, {}],
    [{ ...destination, traffic_source: 'platform' }, {}],
    [{ ...destination, include_sensitive_fields: true }, {}],
    [{ ...destination, subscribed_events: destination.subscribed_events.filter((e) => e.name !== 'adjustment.updated') }, {}],
    [{ ...destination, subscribed_events: undefined }, {}],
    [destination, { PADDLE_API_KEY: 'pdl_sdbx_apikey_wrong' }],
  ]) {
    const { server, base } = await fakePaddle(setting);
    assert.ok(fails(await onlineChecks({ ...good, ...env, PADDLE_API_BASE: base })).length >= 1, JSON.stringify(setting));
    server.close();
  }
});

test('online: the API base can only be the sandbox or this machine', async () => {
  assert.equal(fails(await onlineChecks({ ...good, PADDLE_API_BASE: 'https://api.paddle.com' })).length, 1);
});

test('the webhook address must match whole: scheme, host, port, path, nothing more', () => {
  const want = good.PADDLE_WEBHOOK_URL;
  assert.equal(webhookUrlProblem(want, want), null);
  assert.equal(webhookUrlProblem('https://FICTITIOUS-tunnel.trycloudflare.com/api/v1/billing/webhooks/paddle', want), null);
  assert.equal(webhookUrlProblem('http://fictitious-tunnel.trycloudflare.com/api/v1/billing/webhooks/paddle', want), 'is not https');
  assert.equal(webhookUrlProblem('https://other.trycloudflare.com/api/v1/billing/webhooks/paddle', want), 'points at another host');
  assert.equal(webhookUrlProblem('https://fictitious-tunnel.trycloudflare.com.evil.com/api/v1/billing/webhooks/paddle', want), 'points at another host');
  assert.equal(webhookUrlProblem('https://u:p@fictitious-tunnel.trycloudflare.com/api/v1/billing/webhooks/paddle', want), 'carries credentials');
  assert.equal(webhookUrlProblem('https://fictitious-tunnel.trycloudflare.com/api/v1/billing/webhooks/paddle/', want), 'points at another path');
  assert.equal(webhookUrlProblem('not a url', want), 'is not a URL');
});

test('online: extra subscribed events only warn, and each FAIL names the field without a value', async () => {
  const { server, base } = await fakePaddle({ ...destination, subscribed_events: [...destination.subscribed_events, { name: 'customer.updated' }] });
  const rows = await onlineChecks({ ...good, PADDLE_API_BASE: base });
  assert.deepEqual(fails(rows), []);
  assert.ok(rows.some(([s, l]) => s === 'WARN' && /ignores: 1/.test(l)));
  server.close();
  const bad = await fakePaddle({ ...destination, destination: 'http://evil.example.com/api/v1/billing/webhooks/paddle' });
  const text = (await onlineChecks({ ...good, PADDLE_API_BASE: bad.base })).map(([, l]) => l).join('\n');
  assert.match(text, /the destination is not https/);
  assert.ok(!text.includes('evil.example.com') && !text.includes(good.PADDLE_WEBHOOK_SECRET));
  bad.server.close();
});

test('one list of events: the doctor, the guide and the backend fixtures name the same 15', () => {
  const root = new URL('../../', import.meta.url);
  assert.equal(REQUIRED_EVENTS.length, 15);
  assert.ok(REQUIRED_EVENTS.includes('transaction.updated'));
  const guide = readFileSync(new URL('docs/billing/paddle-sandbox.md', root), 'utf8');
  const row = guide.split('\n').find((l) => l.startsWith('| Events |'));
  assert.ok(row, 'the guide has an Events row');
  assert.deepEqual([...row.matchAll(/`([a-z_]+\.[a-z_]+)`/g)].map((m) => m[1]).sort(), [...REQUIRED_EVENTS].sort());
  const fixtures = readdirSync(new URL('backend/apps/stabileo_billing/test/fixtures/paddle/', root)).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '').replace('-', '.').replace(/-/g, '_'));
  assert.deepEqual(fixtures.sort(), [...REQUIRED_EVENTS].sort());
});

test("a claimed instance whose backend or web would serve on the gate's port fails the check", () => {
  const registry = mkdtempSync(join(tmpdir(), 'inst-'));
  for (const n of ['1', '7']) writeFileSync(join(registry, n), '/somewhere');
  assert.deepEqual(fails(localChecks({ ...good, STABILEO_INST_REGISTRY: registry })), []);
  writeFileSync(join(registry, '9'), '/somewhere');
  assert.deepEqual(fails(localChecks({ ...good, STABILEO_INST_REGISTRY: registry })), ["instance 9 serves on the gate's port 4190: release it or move the gate (GATE_PORT)"]);
  mkdirSync(join(registry, 'notes'));
  assert.equal(fails(localChecks({ ...good, STABILEO_INST_REGISTRY: registry, GATE_PORT: '4193' })).length, 0);
});
