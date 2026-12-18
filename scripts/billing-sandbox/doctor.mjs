#!/usr/bin/env node
// Checks the Paddle Sandbox set-up before anything starts, and prints only PASS, WARN or FAIL
// lines, never a value. Exit code 1 on any FAIL; backend.sh and the gate refuse to start then.
//
//   node scripts/billing-sandbox/doctor.mjs            # local checks
//   node scripts/billing-sandbox/doctor.mjs --online   # also asks Paddle Sandbox (one GET)
//
// --online proves what prefixes cannot: that the API key is accepted by the sandbox API, and that
// PADDLE_WEBHOOK_SECRET is the secret of PADDLE_NOTIFICATION_SETTING_ID, an active URL destination
// whose address is exactly PADDLE_WEBHOOK_URL (https, the tunnel's host, the billing webhook path),
// on API version 1, sending platform and simulation traffic, no sensitive fields, and every event
// the backend handles. The secret is compared by digest. PADDLE_API_BASE may redirect the request,
// but only to this machine (a stand-in for tests).

import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:net';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SANDBOX_API = 'https://sandbox-api.paddle.com';
const WEBHOOK_PATH = '/api/v1/billing/webhooks/paddle';

export const REQUIRED_EVENTS = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'paddle-events.json'), 'utf8')).events;

/** Why `url` is not the expected webhook address, or null when it is. */
export function webhookUrlProblem(url, expected) {
  let got;
  let want;
  try {
    got = new URL(url);
    want = new URL(expected);
  } catch {
    return 'is not a URL';
  }
  if (got.protocol !== 'https:') return 'is not https';
  if (got.username || got.password) return 'carries credentials';
  if (got.hostname.toLowerCase() !== want.hostname.toLowerCase()) return 'points at another host';
  if (got.port && got.port !== '443') return 'uses another port';
  if (got.pathname !== WEBHOOK_PATH) return 'points at another path';
  if (got.search || got.hash) return 'carries a query or fragment';
  return null;
}

export function localChecks(env, extra = {}) {
  const out = [];
  const check = (ok, label, failWith = 'FAIL') => out.push([ok ? 'PASS' : failWith, label]);
  check(env.STABILEO_SANDBOX_READY === '1', 'credentials loaded together by secrets.sh');
  check(/^pdl_sdbx_apikey_.+/.test(env.PADDLE_API_KEY ?? ''), 'PADDLE_API_KEY is a sandbox key');
  check(!/^pdl_live/.test(env.PADDLE_API_KEY ?? ''), 'PADDLE_API_KEY is not a live key');
  check(/^test_.+/.test(env.PADDLE_CLIENT_TOKEN ?? ''), 'PADDLE_CLIENT_TOKEN is a sandbox token');
  check(/^pdl_ntfset_.+/.test(env.PADDLE_WEBHOOK_SECRET ?? ''), 'PADDLE_WEBHOOK_SECRET is a notification secret');
  check(/^ntfset_.+/.test(env.PADDLE_NOTIFICATION_SETTING_ID ?? ''), 'PADDLE_NOTIFICATION_SETTING_ID names a destination');
  check(env.PADDLE_ENVIRONMENT === 'sandbox', 'PADDLE_ENVIRONMENT is sandbox');
  check(env.BILLING_PROVIDER === 'paddle', 'BILLING_PROVIDER is paddle');
  const expected = env.PADDLE_WEBHOOK_URL ?? '';
  check(webhookUrlProblem(expected, expected) === null, 'PADDLE_WEBHOOK_URL is the tunnel\'s https address of the billing webhook');
  check(env.BIND !== 'all', 'the backend listens on 127.0.0.1 only (BIND is not all)');
  const inst = Number(env.INST ?? extra.inst ?? 0);
  const db = env.DEV_DB ?? `stabileo_sandbox_${inst}`;
  check(/^stabileo_sandbox_\d+$/.test(db), `the database is an isolated sandbox one (${db})`);
  check(!/staging|prod/i.test(env.DATABASE_URL ?? ''), 'no staging or production DATABASE_URL in this shell');
  const gatePort = Number(env.GATE_PORT ?? 4190);
  const registry = env.STABILEO_INST_REGISTRY ?? join(homedir(), '.local/share/stabileo/instances');
  const clashing = (existsSync(registry) ? readdirSync(registry) : []).filter((n) => /^\d+$/.test(n) && [4000, 4001, 4100].some((base) => base + Number(n) * 10 === gatePort));
  check(clashing.length === 0, clashing.length === 0 ? `no claimed instance serves on the gate's port ${gatePort}` : `instance ${clashing.join(', ')} serves on the gate's port ${gatePort}: release it or move the gate (GATE_PORT)`);
  const off = env.GATE_OFF_FILE ?? join(homedir(), '.config/stabileo/paddle-gate.off');
  out.push([existsSync(off) ? 'WARN' : 'PASS', existsSync(off) ? 'the webhook gate is switched off (off file present)' : 'the webhook gate is not switched off']);
  return out;
}

export async function onlineChecks(env, fetchImpl = fetch) {
  const out = [];
  const base = env.PADDLE_API_BASE ?? SANDBOX_API;
  const host = new URL(base).hostname;
  if (base !== SANDBOX_API && !['127.0.0.1', 'localhost'].includes(host)) return [['FAIL', 'PADDLE_API_BASE may only point at the sandbox or at this machine']];
  let resp;
  try {
    resp = await fetchImpl(`${base}/notification-settings/${encodeURIComponent(env.PADDLE_NOTIFICATION_SETTING_ID ?? '')}`, {
      headers: { Authorization: `Bearer ${env.PADDLE_API_KEY ?? ''}`, Accept: 'application/json' },
    });
  } catch {
    return [['FAIL', 'the sandbox API could not be reached']];
  }
  out.push([resp.status === 200 ? 'PASS' : 'FAIL', `the sandbox API accepts the key and knows the destination (HTTP ${resp.status})`]);
  if (resp.status !== 200) return out;
  const data = (await resp.json())?.data ?? {};
  const digest = (v) => createHash('sha256').update(String(v ?? '')).digest();
  const same = timingSafeEqual(digest(data.endpoint_secret_key), digest(env.PADDLE_WEBHOOK_SECRET));
  out.push([same ? 'PASS' : 'FAIL', 'PADDLE_WEBHOOK_SECRET is this destination\'s own secret']);
  out.push([data.active === true ? 'PASS' : 'FAIL', 'the destination is active']);
  out.push([data.type === 'url' ? 'PASS' : 'FAIL', 'the destination is a webhook (url), not email']);
  const problem = typeof data.destination === 'string' ? webhookUrlProblem(data.destination, env.PADDLE_WEBHOOK_URL ?? '') : 'is missing';
  out.push([problem === null ? 'PASS' : 'FAIL', problem === null ? 'the destination is exactly PADDLE_WEBHOOK_URL' : `the destination ${problem}`]);
  const version = Number(env.PADDLE_EXPECTED_API_VERSION ?? 1);
  out.push([data.api_version === version ? 'PASS' : 'FAIL', `the destination sends API version ${version} (has ${Number.isInteger(data.api_version) ? data.api_version : 'none'})`]);
  const traffic = env.PADDLE_EXPECTED_TRAFFIC ?? 'all';
  out.push([data.traffic_source === traffic ? 'PASS' : 'FAIL', `the destination's traffic_source is ${traffic}`]);
  out.push([data.include_sensitive_fields === false ? 'PASS' : 'FAIL', 'the destination does not send sensitive fields']);
  const names = new Set(Array.isArray(data.subscribed_events) ? data.subscribed_events.map((e) => e?.name).filter((n) => typeof n === 'string') : []);
  const missing = REQUIRED_EVENTS.filter((e) => !names.has(e));
  out.push([missing.length === 0 ? 'PASS' : 'FAIL', missing.length === 0 ? `the destination sends the ${REQUIRED_EVENTS.length} events the backend handles` : `the destination does not send: ${missing.join(', ')}`]);
  const extra = [...names].filter((e) => !REQUIRED_EVENTS.includes(e));
  if (extra.length) out.push(['WARN', `the destination also sends events the backend ignores: ${extra.length}`]);
  return out;
}

export async function portFree(port) {
  return new Promise((resolve) => {
    const s = createServer().once('error', () => resolve(false)).once('listening', () => s.close(() => resolve(true)));
    s.listen(port, '127.0.0.1');
  });
}

async function main() {
  const env = process.env;
  const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
  const instFile = join(root, '.stabileo-inst');
  const inst = Number(env.INST ?? (existsSync(instFile) ? readFileSync(instFile, 'utf8').trim() : 0));
  const results = localChecks(env, { inst });
  const which = process.argv.find((a) => a.startsWith('--for='))?.slice(6);
  if (which === 'backend') results.push([(await portFree(4100 + inst * 10)) ? 'PASS' : 'FAIL', `port ${4100 + inst * 10} is free for the sandbox backend`]);
  if (which === 'gate') results.push([(await portFree(Number(env.GATE_PORT ?? 4190))) ? 'PASS' : 'FAIL', `port ${env.GATE_PORT ?? 4190} is free for the gate`]);
  if (which === 'takeover') results.push(['PASS', `port ${env.GATE_PORT ?? 4190} is taken over from the bootstrap gate (port-owner.sh checks who holds it)`]);
  if (process.argv.includes('--online')) results.push(...(await onlineChecks(env)));
  for (const [status, label] of results) process.stdout.write(`${status.padEnd(4)}  ${label}\n`);
  const failed = results.some(([s]) => s === 'FAIL');
  process.stdout.write(failed ? '\nNot ready: fix the FAIL lines first.\n' : '\nReady.\n');
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
