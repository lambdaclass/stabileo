// Plays the ten demos' tool calls against an installed server, ending each with open_in_stabileo,
// and checks the numbers each must show (within 1 %). No assistant involved.
//   node mcp/demos/run.mjs [server.js]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEMOS } from './demos.mjs';

const server = process.argv[2] ?? new URL('../dist/package/server.js', import.meta.url).pathname;
let failed = 0;
for (const demo of DEMOS) {
  const child = spawn(process.execPath, [server], { env: { ...process.env, STABILEO_MCP_DIR: mkdtempSync(join(tmpdir(), 'stabileo-demo-')), STABILEO_LOCALE: 'es' }, stdio: ['pipe', 'pipe', 'ignore'] });
  let buf = ''; const wait = new Map(); let seq = 0;
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l.trim()) continue; const m = JSON.parse(l); wait.get(m.id)?.(m); } });
  const request = (method, params) => new Promise((r) => { const id = ++seq; wait.set(id, r); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); });
  await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'demos', version: '0' } });
  const results = {};
  const t0 = Date.now();
  let error = null;
  const play = async (calls) => {
    for (const [name, args] of calls) {
      const r = await request('tools/call', { name, arguments: args });
      if (r.result.isError) throw new Error(`${name}: ${r.result.content[0].text}`);
      results[name] = JSON.parse(r.result.content[0].text);
    }
  };
  try {
    await play(demo.calls);
    if (demo.then) await play(demo.then(results));
    await play([['open_in_stabileo', {}]]);
  } catch (e) { error = e.message; }
  const checks = error ? {} : demo.check(results);
  const bad = Object.entries(checks).filter(([, [got, want]]) => !(Math.abs(got - want) <= 0.01 * Math.abs(want) + 1e-9));
  if (error || bad.length) failed++;
  const link = results.open_in_stabileo;
  console.log(`${error || bad.length ? 'FAIL' : 'ok  '} ${demo.id.padEnd(17)} ${Date.now() - t0} ms  ${error ?? Object.entries(checks).map(([k, [got, want]]) => `${k} ${Number(got.toPrecision(5))} (esperado ${Number(want.toPrecision(5))})`).join(' · ')}${link ? ` · link ${link.length} caracteres` : ''}`);
  child.kill();
}
process.exit(failed ? 1 : 0);
