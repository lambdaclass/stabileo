// Runs Stabileo-Bench with Claude Code: each task with Stabileo's MCP server (tools) and,
// with BASELINE=1, without any tool. Usage:
//   node mcp/bench/run.mjs [task ids…]   (env: BASELINE=1, MODEL=…, TOL=2 (%), OUT=dir)
// Costs real API usage: each task is one `claude -p` run, within the limit of ../eval/spend.mjs.
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TASKS, ANSWER_FORMAT } from './tasks.mjs';
import { ASSISTANT, spending } from '../eval/spend.mjs';

const web = fileURLToPath(new URL('../..', import.meta.url));
const out = process.env.OUT ?? `${web}/mcp/dist/bench`;
mkdirSync(out, { recursive: true });
const config = `${out}/mcp.json`;
writeFileSync(config, JSON.stringify({ mcpServers: { stabileo: { command: 'node', args: [`${web}/mcp/dist/package/server.js`] } } }));
const ids = process.argv.slice(2);
const tasks = ids.length ? TASKS.filter((t) => ids.includes(t.id)) : TASKS;
const tol = Number(process.env.TOL ?? 2);
const modes = process.env.BASELINE ? ['stabileo', 'baseline'] : ['stabileo'];
const rows = [];
const purse = spending(tasks.length * modes.length);

for (const task of tasks) {
  for (const mode of modes) {
    const limit = purse.next();
    if (limit === null) break;
    const prompt = `${task.prompt}\n${mode === 'stabileo' ? 'Use the Stabileo tools to compute it.' : 'Compute it yourself.'}\n${ANSWER_FORMAT(task)}`;
    const args = ['-p', prompt, '--output-format', 'json', '--max-budget-usd', String(limit), ...(process.env.MODEL ? ['--model', process.env.MODEL] : [])];
    if (mode === 'stabileo') args.push('--mcp-config', config, '--strict-mcp-config', '--allowedTools', 'mcp__stabileo__*');
    else args.push('--strict-mcp-config', '--disallowedTools', 'Bash,Edit,Write,Read,WebFetch,WebSearch,Agent,Task,NotebookEdit,Glob,Grep');
    const t0 = Date.now();
    const r = spawnSync(ASSISTANT, args, { encoding: 'utf8', timeout: 600_000, input: '' });
    const secs = (Date.now() - t0) / 1000;
    let text = '', cost = null;
    try { const j = JSON.parse(r.stdout); text = j.result ?? ''; cost = j.total_cost_usd ?? null; } catch { text = r.stdout ?? ''; }
    purse.spent(limit, cost);
    const m = [...text.matchAll(/\{"answers":\s*\{[^{}]*\}\}/g)].at(-1);
    let got = {};
    try { got = m ? JSON.parse(m[0]).answers : {}; } catch { got = {}; }
    const checks = Object.entries(task.answers).map(([k, v]) => {
      const a = Number(got[k]);
      const err = Number.isFinite(a) ? Math.abs(Math.abs(a) - Math.abs(v)) / Math.max(Math.abs(v), 1e-9) * 100 : null;
      return { key: k, expected: +v.toPrecision(5), got: Number.isFinite(a) ? a : null, error_pct: err === null ? null : +err.toFixed(2), ok: err !== null && err <= tol };
    });
    const ok = checks.every((c) => c.ok);
    rows.push({ task: task.id, topic: task.topic, mode, ok, secs: Math.round(secs), cost, checks });
    console.log(`${ok ? '✓' : '✗'} ${task.id} [${mode}] ${Math.round(secs)} s ${cost !== null ? `${cost.toFixed(3)} US$` : ''} ${checks.map((c) => `${c.key}=${c.got ?? '—'} (${c.expected})`).join(' ')}`);
  }
}
const score = (mode) => { const r = rows.filter((x) => x.mode === mode); return `${r.filter((x) => x.ok).length}/${r.length}`; };
const md = [`# Stabileo-Bench (${new Date().toISOString().slice(0, 16)})`, '', `Tolerance ${tol} % on every answer. ${modes.map((m) => `${m}: ${score(m)}`).join(' · ')}.`, '',
  '| Task | Mode | Result | Time | Cost | Answers (got / expected) |', '|---|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.task} | ${r.mode} | ${r.ok ? 'pass' : 'fail'} | ${r.secs} s | ${r.cost !== null ? r.cost.toFixed(3) : ''} | ${r.checks.map((c) => `${c.key}: ${c.got ?? '—'} / ${c.expected}`).join('; ')} |`)].join('\n');
writeFileSync(`${out}/result-${Date.now()}.md`, md);
writeFileSync(`${out}/result-latest.json`, JSON.stringify(rows, null, 1));
console.log(`\n${modes.map((m) => `${m}: ${score(m)}`).join(' · ')}`);
purse.close();
