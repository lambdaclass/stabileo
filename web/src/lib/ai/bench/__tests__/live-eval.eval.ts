import { afterAll, describe, expect, it } from 'vitest';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import '../../../store/index';
import { buildModel } from '../../browser-provider';
import type { AiProviderId } from '../../keys.svelte';
import type { ConversationMessage } from '../../client';
import { runRecorded, summarizeRuns, type RecordedCall, type RecordedRun, type RunResult } from '../runner';
import type { BenchExpect } from '../score';
import { BENCH_METRIC } from '../physics';

/**
 * The AI as the person meets it, measured: each brief goes to a real model through the app's own
 * request (prompt, tools, limits), its answer is placed, solved, reviewed and scored by the bench,
 * and written as a recorded run that replays without a model. The `eval` project exists only with
 * a key, so the unit gate never meets it:
 *
 *   make eval.web.ai AI_EVAL_KEY=<key> [AI_EVAL_PROVIDER=anthropic|openai|openrouter]
 *   [AI_EVAL_MODEL=<id>] [AI_EVAL_OUT=<folder>] [ONLY=<brief id pattern>]
 * A question the model asks back is answered with
 * "take sensible values", twice at most. A brief fails when its answer errs, places nothing, or
 * scores under its floor.
 */

interface Brief { id: string; mode: '2d' | '3d' | 'pro'; request: string; expect?: BenchExpect; minScore: number }

const KEY = process.env.AI_EVAL_KEY ?? '';
const PROVIDER = (process.env.AI_EVAL_PROVIDER ?? 'anthropic') as AiProviderId;
const OUT = process.env.AI_EVAL_OUT ?? '';
const BRIEFS: Brief[] = (JSON.parse(readFileSync(join(__dirname, '..', 'briefs', 'briefs.json'), 'utf8')) as { briefs: Brief[] })
  .briefs;
const FOLLOW_UP = 'Tomá valores razonables para lo que falte y armalo.';

/** The tool call the app read from the model's answer, as the bench replays it. */
function callOf(raw: string | undefined): RecordedCall | null {
  const m = /^tool_call: ([\w-]+)\((.*)\)$/s.exec(raw ?? '');
  return m ? { name: m[1]!, input: JSON.parse(m[2]!) as Record<string, unknown> } : null;
}

async function answer(brief: Brief): Promise<RecordedRun> {
  const creds = { provider: PROVIDER, apiKey: KEY, ...(process.env.AI_EVAL_MODEL ? { model: process.env.AI_EVAL_MODEL } : {}) };
  const messages: ConversationMessage[] = [];
  const calls: RecordedCall[] = [];
  let said = '';
  let request = brief.request;
  for (let turn = 0; turn < 3; turn++) {
    const r = await buildModel(creds, request, 'es', brief.mode === 'pro' ? '3d' : brief.mode, undefined, undefined, messages, undefined, undefined, { pro: brief.mode === 'pro' });
    const call = callOf(r.rawAiResponse);
    // A request that lacks data is answered when the question comes: what follows it is another answer.
    if (r.ask && !brief.expect?.abstain) {
      messages.push({ role: 'user', content: request }, { role: 'assistant', content: r.rawAiResponse ?? r.message });
      request = FOLLOW_UP;
      continue;
    }
    if (call) calls.push({ ...call, inputTokens: r.meta?.inputTokens, outputTokens: r.meta?.outputTokens });
    else said = r.message;
    break;
  }
  return { id: brief.id, variant: process.env.AI_EVAL_MODEL ?? PROVIDER, mode: brief.mode, request: brief.request, calls, ...(said ? { said } : {}), ...(brief.expect ? { expect: brief.expect } : {}) };
}

describe('the AI on a real model, scored by the bench', () => {
  const results: RunResult[] = [];

  afterAll(() => {
    const summary = { at: new Date().toISOString(), provider: PROVIDER, model: process.env.AI_EVAL_MODEL ?? null, variants: summarizeRuns(results), metric: BENCH_METRIC, runs: results.map((r) => ({ id: r.id, pass: r.pass, score: r.score?.total ?? null, gates: r.score?.gates ?? [], errors: r.errors, calls: r.calls, inputTokens: r.inputTokens, outputTokens: r.outputTokens })) };
    if (OUT) writeFileSync(join(OUT, 'summary.json'), `${JSON.stringify(summary, null, 1)}\n`);
    console.log(JSON.stringify(summary.runs, null, 1));
  });

  for (const brief of BRIEFS) {
    it(`${brief.id}: ${brief.expect?.abstain ? 'asks, and places no model' : `answers with a model that places, solves, is what was asked and scores at least ${brief.minScore}`}`, async () => {
      expect(KEY, 'AI_EVAL_KEY names the key the eval spends').not.toBe('');
      const run = await answer(brief);
      if (OUT) { mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, `${brief.id}.json`), `${JSON.stringify(run, null, 1)}\n`); }
      const result = await runRecorded(run);
      results.push(result);
      if (!brief.expect?.abstain) expect(run.calls.length, 'the model answered with a tool').toBeGreaterThan(0);
      expect(result.errors).toEqual([]);
      expect(result.pass, `not the answer asked: ${[...(result.score?.gates ?? []), ...result.scope.missing].join('; ') || (brief.expect?.abstain ? 'a model where a question was due' : 'not solved or under the pass mark')}`).toBe(true);
      if (!brief.expect?.abstain) expect(result.score?.total ?? 0).toBeGreaterThanOrEqual(brief.minScore);
    }, 600_000);
  }
});
