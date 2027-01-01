// The limit on what an evaluation with a real assistant spends, and the session it is spent in. Nothing
// starts without a limit; each session is given at most what is left of it, and what a session does not
// report counts as spent whole. A session runs in an empty folder outside the repository and without the
// assistant's own tools: the expected answers are files of this repository.
// It runs on the quota of a Claude subscription and refuses to start where it could be charged for,
// unless STABILEO_EVAL_PAID=1.
//   STABILEO_EVAL_ACCEPT_COSTS=1 STABILEO_EVAL_MAX_USD=<total> [STABILEO_EVAL_SESSION_USD=1] [STABILEO_EVAL_PLAN=1] [STABILEO_EVAL_PAID=1]
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const amount = (name) => { const v = Number(process.env[name]); return Number.isFinite(v) && v > 0 ? v : null; };
const cents = (v) => Math.round(v * 1e4) / 1e4;

const OWN_TOOLS = 'Bash,Edit,Write,Read,WebFetch,WebSearch,Agent,Task,NotebookEdit,Glob,Grep';

const assistant = () => process.env.STABILEO_EVAL_ASSISTANT ?? 'claude';
const PAID_ACCESS = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY'];

/** Why a session could cost money beyond the subscription. Empty when it cannot. */
export function charges() {
  const why = PAID_ACCESS.filter((name) => process.env[name]).map((name) => `${name} is set`);
  let signIn = {}, account = {};
  try { signIn = JSON.parse(spawnSync(assistant(), ['auth', 'status'], { encoding: 'utf8', timeout: 30_000, input: '' }).stdout); } catch { /* reported below */ }
  if (signIn.authMethod !== 'claude.ai' || signIn.apiProvider !== 'firstParty' || !signIn.subscriptionType) why.push('the assistant is not signed in with a Claude subscription');
  try { account = JSON.parse(readFileSync(join(process.env.CLAUDE_CONFIG_DIR || homedir(), '.claude.json'), 'utf8')).oauthAccount ?? {}; } catch { /* reported below */ }
  if (account.hasExtraUsageEnabled !== false) why.push(account.hasExtraUsageEnabled ? 'the account has paid extra usage turned on' : 'whether the account has paid extra usage turned on is unknown');
  return why;
}

export function ask(args, limit, timeout) {
  const cwd = mkdtempSync(join(tmpdir(), 'stabileo-eval-'));
  const own = ['--strict-mcp-config', '--setting-sources', 'project', '--disallowedTools', OWN_TOOLS, '--max-budget-usd', String(limit), ...(process.env.MODEL ? ['--model', process.env.MODEL] : [])];
  try { return spawnSync(assistant(), [...args, ...own], { cwd, encoding: 'utf8', timeout, input: '', maxBuffer: 64 * 1024 * 1024 }); }
  finally { rmSync(cwd, { recursive: true, force: true }); }
}

/** What governs the run of `sessions` sessions, or the end of the process when it may not start. */
export function spending(sessions) {
  const stop = (code, m) => { (code ? console.error : console.log)(m); process.exit(code); };
  if (process.env.STABILEO_EVAL_ACCEPT_COSTS !== '1') stop(2, 'This runs real assistant sessions and spends usage. Set STABILEO_EVAL_ACCEPT_COSTS=1 to run it.');
  const total = amount('STABILEO_EVAL_MAX_USD');
  if (total === null) stop(2, 'Set STABILEO_EVAL_MAX_USD to the most this run may spend, in US$.');
  const each = amount('STABILEO_EVAL_SESSION_USD') ?? 1;
  if (process.env.STABILEO_EVAL_PLAN === '1') stop(0, `${sessions} session(s), ${total} US$ at most, ${Math.min(each, total)} US$ at most in each. Nothing was run.`);
  const paid = process.env.STABILEO_EVAL_PAID === '1';
  const why = paid ? [] : charges();
  if (why.length) stop(2, `Nothing was run: this could be charged. ${why.join('; ')}. STABILEO_EVAL_PAID=1 accepts charges.`);
  let left = total, run = 0;
  return {
    /** The limit of the next session, or null when there is nothing left for it. */
    next: () => (left > 0.01 ? cents(Math.min(each, left)) : null),
    spent(limit, reported, output = '') {
      run++;
      left = cents(left - (Number.isFinite(reported) ? reported : limit));
      if (!paid && /"isUsingOverage":\s*true/.test(output)) { left = 0; console.log('the plan ran out and paid usage began: no other session is started'); }
    },
    close() { if (run < sessions) console.log(`limit reached: ${sessions - run} session(s) not run, neither passed nor failed`); return { sessions_run: run, sessions_not_run: sessions - run, limit_usd: total, left_usd: left }; },
  };
}
