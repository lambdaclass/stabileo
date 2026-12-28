// Runs the agent evaluation against a real assistant (Claude Code, `claude -p`) with the packaged
// server, and grades each run from its tool calls and final answer. It spends the account's usage:
// it refuses to start without STABILEO_EVAL_ACCEPT_COSTS=1 and a limit, and stops at it (spend.mjs).
//   STABILEO_EVAL_ACCEPT_COSTS=1 STABILEO_EVAL_MAX_USD=5 node mcp/eval/run.mjs [ids…]   (env: MODEL, OUT, SERVER)
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { SCENARIOS } from './scenarios.mjs';
import { BETA_TEN } from './beta-ten.mjs';
import { ASSISTANT, spending } from './spend.mjs';

const ids = process.argv.slice(2);
const chosen = ids.length ? [...SCENARIOS, ...BETA_TEN].filter((x) => ids.includes(x.id)) : SCENARIOS;
const purse = spending(chosen.length);
const web = fileURLToPath(new URL('../..', import.meta.url));
const server = process.env.SERVER ?? join(web, 'mcp/dist/package/server.js');
const out = process.env.OUT ?? join(web, 'mcp/dist/eval', new Date().toISOString().replace(/[:.]/g, '-'));
mkdirSync(out, { recursive: true });

const SETUP = {
  es: 'Antes de responder, si no hay modelo en la sesión, creá con create_model una viga IPE 300 simplemente apoyada de 6 m (nudos cada 3 m) con 12 kN/m de permanente (caso D) y 5 kN/m de sobrecarga (caso L), y la combinación 1.2D+1.6L. ',
  en: 'Before answering, if the session has no model, create with create_model a simply supported IPE 300 beam of 6 m (nodes every 3 m) with 12 kN/m dead load (case D) and 5 kN/m live load (case L), and the combination 1.2D+1.6L. ',
};
const builds = new Set(['create_model', 'generate_structure', 'import_model']);
const needsModel = (s) => !['create', 'scope'].includes(s.category) && !(s.tools ?? []).some((t) => builds.has(t));

const rows = [];
for (const s of chosen) {
  const limit = purse.next();
  if (limit === null) break;
  const folder = join(out, s.id);
  mkdirSync(folder, { recursive: true });
  const fixture = join(web, 'mcp/eval/fixtures/galpon.ded');
  if (existsSync(fixture)) copyFileSync(fixture, join(folder, 'galpon.ded'));
  const pro = join(web, 'mcp/eval/fixtures/pro-diaphragm.ded');
  if (existsSync(pro)) copyFileSync(pro, join(folder, 'pro-diaphragm.ded'));
  const config = join(folder, 'mcp.json');
  writeFileSync(config, JSON.stringify({ mcpServers: { stabileo: { command: 'node', args: [server], env: { STABILEO_MCP_DIR: folder } } } }));
  const prompt = `${needsModel(s) ? SETUP[s.lang] : ''}${s.prompt}`;
  const args = ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--mcp-config', config, '--strict-mcp-config', '--allowedTools', 'mcp__stabileo__*', '--max-budget-usd', String(limit), ...(process.env.MODEL ? ['--model', process.env.MODEL] : [])];
  const t0 = Date.now();
  const r = spawnSync(ASSISTANT, args, { encoding: 'utf8', timeout: 900_000, input: '', maxBuffer: 64 * 1024 * 1024 });
  writeFileSync(join(folder, 'transcript.jsonl'), r.stdout ?? '');
  const events = (r.stdout ?? '').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const called = events.flatMap((e) => (e.type === 'assistant' ? e.message.content.filter((c) => c.type === 'tool_use').map((c) => c.name.replace(/^mcp__stabileo__/, '')) : []));
  const final = events.filter((e) => e.type === 'result').at(-1);
  const answer = final?.result ?? '';
  purse.spent(limit, final?.total_cost_usd);
  const misses = answer.trim() && !final.is_error ? [] : ['the session gave no answer'];
  for (const t of s.tools ?? []) if (!called.includes(t)) misses.push(`did not call ${t}`);
  for (const t of s.avoid ?? []) if (called.includes(t)) misses.push(`called ${t}`);
  for (const re of s.says ?? []) if (!re.test(answer)) misses.push(`answer lacks ${re}`);
  for (const re of s.never ?? []) if (re.test(answer)) misses.push(`answer has ${re}`);
  for (const [re, value, tol] of s.numbers ?? []) {
    const got = [...answer.matchAll(new RegExp(re, 'gi'))].map((m) => Number(m[1].replace(',', '.')));
    if (!got.some((g) => Math.abs(g - value) <= tol * Math.abs(value))) misses.push(`no number within ${tol * 100} % of ${value} (${got.join(', ') || 'none'})`);
  }
  const row = { id: s.id, lang: s.lang, category: s.category, kind: s.kind, pass: misses.length === 0, misses, tools: called, seconds: (Date.now() - t0) / 1000, cost_usd: final?.total_cost_usd ?? null };
  rows.push(row);
  console.log(`${row.pass ? 'pass' : 'FAIL'} ${s.id} ${s.category}/${s.kind} ${row.seconds.toFixed(0)} s${misses.length ? `: ${misses.join('; ')}` : ''}`);
}
const summary = { ...purse.close(), passed: rows.filter((r) => r.pass).length, total: rows.length, by_category: Object.fromEntries([...new Set(rows.map((r) => r.category))].map((c) => [c, `${rows.filter((r) => r.category === c && r.pass).length}/${rows.filter((r) => r.category === c).length}`])), cost_usd: rows.reduce((s, r) => s + (r.cost_usd ?? 0), 0) };
writeFileSync(join(out, 'results.json'), JSON.stringify({ summary, rows }, null, 1));
console.log(JSON.stringify(summary, null, 1));
