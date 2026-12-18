// node --test scripts/billing-sandbox/doctor.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { localChecks, onlineChecks } from './doctor.mjs';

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

const destination = { id: good.PADDLE_NOTIFICATION_SETTING_ID, active: true, type: 'url', destination: 'https://x.trycloudflare.com/api/v1/billing/webhooks/paddle', endpoint_secret_key: good.PADDLE_WEBHOOK_SECRET };

test('online: the key is accepted and the secret is the destination\'s own', async () => {
  const { server, base } = await fakePaddle(destination);
  assert.deepEqual(fails(await onlineChecks({ ...good, PADDLE_API_BASE: base })), []);
  server.close();
});

test('online: another destination\'s secret, an inactive one, another path or a rejected key all fail', async () => {
  for (const [setting, env] of [
    [{ ...destination, endpoint_secret_key: 'pdl_ntfset_someone_else' }, {}],
    [{ ...destination, active: false }, {}],
    [{ ...destination, destination: 'https://x.trycloudflare.com/api/v1/auth/me' }, {}],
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
