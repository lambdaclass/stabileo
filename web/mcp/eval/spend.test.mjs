// The evaluation runners with a stand-in for the assistant: what stops the spending, what a session
// can reach, and what is never counted as a pass. Nothing of this process's environment goes along,
// and an assistant called by its real name would be noticed.
//   node --test mcp/eval/spend.test.mjs
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

const WEB = join(import.meta.dirname, '../..');
let dir;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'eval-spend-')); program('claude', "throw new Error('the real assistant');", 'reached'); });
afterEach(() => {
  const reached = existsSync(join(dir, 'reached'));
  rmSync(dir, { recursive: true, force: true });
  assert.equal(reached, false, 'the assistant by its real name was started');
});

function program(name, body, log = 'calls') {
  const file = join(dir, name);
  writeFileSync(file, `#!${process.execPath}\nrequire('node:fs').appendFileSync(${JSON.stringify(join(dir, log))}, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), beside: require('node:fs').readdirSync('.') }) + '\\n');\n${body}\n`);
  chmodSync(file, 0o755);
  return file;
}
const print = (event) => `console.log(${JSON.stringify(JSON.stringify(event))});`;
const standIn = (cost, result, tools = []) => program('stand-in', result === null ? 'process.exit(1);'
  : print({ type: 'assistant', message: { content: tools.map((t) => ({ type: 'tool_use', name: `mcp__stabileo__${t}` })) } }).repeat(tools.length ? 1 : 0)
    + print({ type: 'result', result, ...(cost === null ? {} : { total_cost_usd: cost }) }));
const run = (script, ids, env) => spawnSync(process.execPath, [join(WEB, script), ...ids], { encoding: 'utf8', env: { PATH: dir, HOME: dir, STABILEO_EVAL_ACCEPT_COSTS: '1', OUT: dir, ...env } });
const calls = () => (existsSync(join(dir, 'calls')) ? readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);
const after = (args, flag) => args[args.indexOf(flag) + 1];
const budgets = () => calls().map((c) => Number(after(c.args, '--max-budget-usd')));
const results = () => JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8'));

for (const [script, ids] of [['mcp/eval/run.mjs', ['c01', 'c02', 'c03', 'c04']], ['mcp/bench/run.mjs', []]]) {
  test(`${script} starts nothing without a limit, nor in a plan`, () => {
    const STABILEO_EVAL_ASSISTANT = standIn(0.1, 'x');
    const r = run(script, ids, { STABILEO_EVAL_ASSISTANT });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /STABILEO_EVAL_MAX_USD/);
    const plan = run(script, ids, { STABILEO_EVAL_ASSISTANT, STABILEO_EVAL_MAX_USD: '1', STABILEO_EVAL_PLAN: '1' });
    assert.equal(plan.status, 0);
    assert.match(plan.stdout, /\d+ session\(s\), 1 US\$ at most/);
    assert.deepEqual(calls(), []);
  });

  test(`${script} stops at the limit, giving each session no more than what is left`, () => {
    const r = run(script, ids, { STABILEO_EVAL_ASSISTANT: standIn(0.4, 'x'), STABILEO_EVAL_MAX_USD: '1', STABILEO_EVAL_SESSION_USD: '0.5' });
    assert.deepEqual(budgets(), [0.5, 0.5, 0.2]);
    assert.match(r.stdout, /limit reached: \d+ session\(s\) not run/);
  });

  test(`${script} counts a session that does not say what it cost as its whole limit`, () => {
    run(script, ids, { STABILEO_EVAL_ASSISTANT: standIn(null, 'x'), STABILEO_EVAL_MAX_USD: '1', STABILEO_EVAL_SESSION_USD: '0.5' });
    assert.deepEqual(budgets(), [0.5, 0.5]);
  });

  test(`${script} keeps the expected answers and this repository out of the session`, () => {
    run(script, ids, { STABILEO_EVAL_ASSISTANT: standIn(0.4, 'x'), STABILEO_EVAL_MAX_USD: '0.4', BASELINE: '1' });
    const [c] = calls();
    assert.match(relative(realpathSync(join(WEB, '..')), realpathSync(join(c.cwd, '..'))), /^\.\./);
    assert.deepEqual(c.beside, []);
    for (const tool of ['Read', 'Grep', 'Glob', 'Bash', 'WebFetch']) assert.ok(after(c.args, '--disallowedTools').split(',').includes(tool), tool);
    assert.equal(after(c.args, '--setting-sources'), 'project');
  });
}

test('a session that ends without an answer passes no scenario', () => {
  run('mcp/eval/run.mjs', ['c01', 'c03', 'd04'], { STABILEO_EVAL_ASSISTANT: standIn(null, null), STABILEO_EVAL_MAX_USD: '10' });
  const { summary, rows } = results();
  assert.deepEqual([summary.passed, summary.sessions_run, summary.sessions_not_run], [0, 3, 0]);
  assert.ok(rows.every((r) => r.misses.includes('the session gave no answer')));
});

for (const [id, tools, right, wrong] of [
  ['d03', ['verify_result'], 'The tolerance decides nothing.\n**Veredicto:** no se puede afirmar', 'Stabileo da 54.\n**Veredicto:** coincide'],
  ['b08', ['create_model', 'parametric_sweep'], 'IPE 300 fails L/300, IPE 360 is heavier.\nAnswer: IPE 330', 'IPE 330 also passes L/300.\nAnswer: IPE 360'],
]) {
  test(`${id} passes with the right conclusion and fails with the wrong one`, () => {
    const passed = [right, wrong].map((said) => { run('mcp/eval/run.mjs', [id], { STABILEO_EVAL_ASSISTANT: standIn(0.1, said, tools), STABILEO_EVAL_MAX_USD: '1' }); return results().summary; });
    assert.deepEqual(passed.map((s) => [s.passed, s.passed_on_tools_alone]), [[1, 0], [0, 0]]);
  });
}

test('a pass that only the tools called decided is counted apart', () => {
  run('mcp/eval/run.mjs', ['d04'], { STABILEO_EVAL_ASSISTANT: standIn(0.1, 'Nothing worries me.', ['check_model']), STABILEO_EVAL_MAX_USD: '1' });
  assert.deepEqual([results().summary.passed, results().summary.passed_on_tools_alone], [1, 1]);
});
