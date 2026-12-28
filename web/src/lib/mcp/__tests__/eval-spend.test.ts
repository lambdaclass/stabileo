/** The evaluation runners with a stand-in for the assistant: what stops the spending, and what is never counted as a pass. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

const WEB = join(import.meta.dirname, '../../../..');
let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'eval-spend-')); program('claude', `throw new Error('the real assistant');`, 'reached'); });
afterEach(() => {
  const reached = existsSync(join(dir, 'reached'));
  rmSync(dir, { recursive: true, force: true });
  expect(reached, 'the assistant by its real name was started').toBe(false);
});

function program(name: string, body: string, log = 'calls') {
  const file = join(dir, name);
  writeFileSync(file, `#!${process.execPath}\nrequire('node:fs').appendFileSync(${JSON.stringify(join(dir, log))}, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), beside: require('node:fs').readdirSync('.') }) + '\\n');\n${body}\n`);
  chmodSync(file, 0o755);
  return file;
}
/** A program in the assistant's place: it notes its arguments, costs what it is told and answers what it is told, or nothing. */
const standIn = (cost: number | null, result: string | null, tools: string[] = []) =>
  program('stand-in', result === null ? 'process.exit(1);' : `${tools.length ? `console.log(${JSON.stringify(JSON.stringify({ type: 'assistant', message: { content: tools.map((t) => ({ type: 'tool_use', name: `mcp__stabileo__${t}` })) } }))});` : ''}console.log(${JSON.stringify(JSON.stringify({ type: 'result', result, ...(cost === null ? {} : { total_cost_usd: cost }) }))});`);
/** Nothing of this process's environment goes along: no account, and no other program on the path. */
const run = (script: string, ids: string[], env: Record<string, string>) => spawnSync(process.execPath, [join(WEB, script), ...ids], { encoding: 'utf8', env: { PATH: dir, HOME: dir, STABILEO_EVAL_ACCEPT_COSTS: '1', OUT: dir, ...env } });
const calls = () => (existsSync(join(dir, 'calls')) ? readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { args: string[]; cwd: string; beside: string[] }) : []);
const after = (args: string[], flag: string) => args[args.indexOf(flag) + 1];
const budgets = () => calls().map((c) => Number(after(c.args, '--max-budget-usd')));

for (const [script, ids] of [['mcp/eval/run.mjs', ['c01', 'c02', 'c03', 'c04']], ['mcp/bench/run.mjs', []]] as const) {
  it(`${script} starts nothing without a limit, nor in a plan`, () => {
    const STABILEO_EVAL_ASSISTANT = standIn(0.1, 'x');
    const r = run(script, [...ids], { STABILEO_EVAL_ASSISTANT });
    expect([r.status, r.stderr]).toEqual([2, expect.stringContaining('STABILEO_EVAL_MAX_USD')]);
    const plan = run(script, [...ids], { STABILEO_EVAL_ASSISTANT, STABILEO_EVAL_MAX_USD: '1', STABILEO_EVAL_PLAN: '1' });
    expect([plan.status, plan.stdout]).toEqual([0, expect.stringMatching(/\d+ session\(s\), 1 US\$ at most/)]);
    expect(calls()).toEqual([]);
  });

  it(`${script} stops at the limit, giving each session no more than what is left`, () => {
    const r = run(script, [...ids], { STABILEO_EVAL_ASSISTANT: standIn(0.4, 'x'), STABILEO_EVAL_MAX_USD: '1', STABILEO_EVAL_SESSION_USD: '0.5' });
    expect(budgets()).toEqual([0.5, 0.5, 0.2]);
    expect(r.stdout).toMatch(/limit reached: \d+ session\(s\) not run/);
  });

  it(`${script} keeps the expected answers and this repository out of the session`, () => {
    run(script, [...ids], { STABILEO_EVAL_ASSISTANT: standIn(0.4, 'x'), STABILEO_EVAL_MAX_USD: '0.4', BASELINE: '1' });
    const [c] = calls();
    expect(relative(realpathSync(join(WEB, '..')), realpathSync(join(c.cwd, '..')))).toMatch(/^\.\./);
    expect(c.beside).toEqual([]);
    expect(after(c.args, '--disallowedTools').split(',')).toEqual(expect.arrayContaining(['Read', 'Grep', 'Glob', 'Bash', 'WebFetch']));
    expect(after(c.args, '--setting-sources')).toBe('project');
  });

  it(`${script} counts a session that does not say what it cost as its whole limit`, () => {
    run(script, [...ids], { STABILEO_EVAL_ASSISTANT: standIn(null, 'x'), STABILEO_EVAL_MAX_USD: '1', STABILEO_EVAL_SESSION_USD: '0.5' });
    expect(budgets()).toEqual([0.5, 0.5]);
  });
}

it('a session that ends without an answer passes no scenario', async () => {
  const { SCENARIOS } = await import(/* @vite-ignore */ join(WEB, 'mcp/eval/scenarios.mjs'));
  const lenient = SCENARIOS.filter((s: any) => !s.tools?.length && !s.says?.length && !s.numbers?.length).map((s: any) => s.id);
  run('mcp/eval/run.mjs', [...lenient.slice(0, 2), 'c01'], { STABILEO_EVAL_ASSISTANT: standIn(null, null), STABILEO_EVAL_MAX_USD: '10' });
  const { summary, rows } = JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8'));
  expect(summary).toMatchObject({ passed: 0, sessions_run: rows.length, sessions_not_run: 0 });
  expect(rows.every((r: any) => r.misses.includes('the session gave no answer'))).toBe(true);
});

for (const [id, tools, right, wrong] of [
  ['d03', ['verify_result'], 'The tolerance decides nothing.\n**Veredicto:** no se puede afirmar', 'Stabileo da 54.\n**Veredicto:** coincide'],
  ['b08', ['create_model', 'parametric_sweep'], 'IPE 300 fails L/300, IPE 360 is heavier.\nAnswer: IPE 330', 'IPE 330 also passes L/300.\nAnswer: IPE 360'],
] as const) {
  it(`${id} passes with the right conclusion and fails with the wrong one`, () => {
    const passes = [right, wrong].map((said) => {
      run('mcp/eval/run.mjs', [id], { STABILEO_EVAL_ASSISTANT: standIn(0.1, said, [...tools]), STABILEO_EVAL_MAX_USD: '1' });
      return JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8')).summary;
    });
    expect(passes).toMatchObject([{ passed: 1, passed_on_tools_alone: 0 }, { passed: 0 }]);
  });
}

it('a pass that only the tools called decided is counted apart', () => {
  run('mcp/eval/run.mjs', ['d04'], { STABILEO_EVAL_ASSISTANT: standIn(0.1, 'Nothing worries me.', ['check_model']), STABILEO_EVAL_MAX_USD: '1' });
  expect(JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8')).summary).toMatchObject({ passed: 1, passed_on_tools_alone: 1 });
});
