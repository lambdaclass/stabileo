// The limit on what an evaluation with a real assistant spends. Nothing starts without one; each
// session is given at most what is left of it, and what a session does not report counts as spent whole.
//   STABILEO_EVAL_ACCEPT_COSTS=1 STABILEO_EVAL_MAX_USD=<total> [STABILEO_EVAL_SESSION_USD=1] [STABILEO_EVAL_PLAN=1]
const amount = (name) => { const v = Number(process.env[name]); return Number.isFinite(v) && v > 0 ? v : null; };
const cents = (v) => Math.round(v * 1e4) / 1e4;

export const ASSISTANT = process.env.STABILEO_EVAL_ASSISTANT ?? 'claude';

/** What governs the run of `sessions` sessions, or the end of the process when it may not start. */
export function spending(sessions) {
  const stop = (code, m) => { (code ? console.error : console.log)(m); process.exit(code); };
  if (process.env.STABILEO_EVAL_ACCEPT_COSTS !== '1') stop(2, 'This runs real assistant sessions and spends usage. Set STABILEO_EVAL_ACCEPT_COSTS=1 to run it.');
  const total = amount('STABILEO_EVAL_MAX_USD');
  if (total === null) stop(2, 'Set STABILEO_EVAL_MAX_USD to the most this run may spend, in US$.');
  const each = amount('STABILEO_EVAL_SESSION_USD') ?? 1;
  if (process.env.STABILEO_EVAL_PLAN === '1') stop(0, `${sessions} session(s), ${total} US$ at most, ${Math.min(each, total)} US$ at most in each. Nothing was run.`);
  let left = total, run = 0;
  return {
    /** The limit of the next session, or null when there is nothing left for it. */
    next: () => (left > 0.01 ? cents(Math.min(each, left)) : null),
    spent(limit, reported) { run++; left = cents(left - (Number.isFinite(reported) ? reported : limit)); },
    close() { if (run < sessions) console.log(`limit reached: ${sessions - run} session(s) not run, neither passed nor failed`); return { sessions_run: run, sessions_not_run: sessions - run, limit_usd: total, left_usd: left }; },
  };
}
