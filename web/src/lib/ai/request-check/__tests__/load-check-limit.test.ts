import { beforeEach, describe, expect, it } from 'vitest';
import { setLocale } from '../../../i18n';
import { checkedLoad, interpretedLoad, solvedLoad } from '../../interpreted-load';
import { appliedOutcome } from '../../applied-outcome';
import { SCENARIOS, type Scenario } from '../__reference__/provider-answers';
import { emptyPlane, place, solvedStatics } from './solved';

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.01, 1e-3 * Math.abs(b));

/** What the chat says once the answer is applied, with the load check alone. */
function told(s: Scenario): { tone: string; line: string | null } {
  place(s.answer.name, s.answer.input);
  const load = checkedLoad(interpretedLoad({ name: s.answer.name, input: { interpretation: 'test', ...s.answer.input } }), solvedLoad());
  const outcome = appliedOutcome({ solvedError: null, results: true, solver: [], findings: [], loadDiffers: !!load && !load.agrees });
  return { tone: outcome.tone, line: load ? (load.agrees ? 'agrees' : 'differs') : null };
}

beforeEach(async () => { emptyPlane(); await setLocale('en'); });

describe('the engine solves each answer as statics says, by hand', () => {
  it.each(SCENARIOS.map((s) => [s.id, s] as const))('%s', (_id, s) => {
    place(s.answer.name, s.answer.input);
    const got = solvedStatics();
    expect(got.up.length).toBe(s.drafted.up.length);
    got.up.forEach((v, k) => expect(near(v, s.drafted.up[k]!), `reaction ${k}: ${v} for ${s.drafted.up[k]}`).toBe(true));
    expect(near(got.moment, s.drafted.moment), `moment ${got.moment} for ${s.drafted.moment}`).toBe(true);
  });
});

describe('the load check alone: an answer that is not what was asked is applied as a success', () => {
  it.each(SCENARIOS.filter((s) => s.injected === null).map((s) => [s.id, s] as const))('the right answer %s is applied as a success', (_id, s) => {
    expect(told(s).tone).toBe('success');
  });

  it.each([
    ['omitted', 'agrees'],
    ['inverted', 'agrees'],
    ['times-1000', 'agrees'],
    ['span', 'agrees'],
    ['moved-by-the-tool', 'agrees'],
    ['moved-as-written', null],
    ['same-resultant-as-written', null],
    ['same-resultant-by-the-tool', 'agrees'],
    ['cancelling-as-written', null],
    ['cancelling-by-the-tool', 'agrees'],
    ['support-fixed-ends', 'agrees'],
    ['support-beam-for-cantilever', 'agrees'],
  ] as const)('%s: a success, and the load line says %s', (id, line) => {
    const s = SCENARIOS.find((x) => x.id === id)!;
    expect(s.asked).not.toEqual(s.drafted);
    expect(told(s)).toEqual({ tone: 'success', line });
  });

  it('every injected error is in the table above', () => {
    expect(SCENARIOS.filter((s) => s.injected).length).toBe(12);
  });
});
