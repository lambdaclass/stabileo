/**
 * EN 1990 A1.3.1(1): each country combines by 6.10 or by 6.10a and 6.10b. The factors are written by hand from Table A1.2(B)
 * (γG 1.35 and 1.0, γQ 1.5) with the ξ and γG,inf of each annex.
 */
import { describe, expect, it } from 'vitest';
import type { CombinationInputs, LoadCombinationSpec } from '../../cirsoc101/combinations';
import type { LoadPlanInput } from '../../../engine/loads/load-plan';
import { ANNEXES, EUROCODE_COUNTRIES, annexCountry } from '../annexes';
import { permanentRule, readToday, strengthCombinations } from '../basis';

const ci = (over: Partial<CombinationInputs['present']> = {}): CombinationInputs => ({
  present: { L: true, Lr: false, S: false, R: false, W: false, E: false, F: false, H: false, ...over },
});
const factors = (c: LoadCombinationSpec) => Object.fromEntries(c.terms.map((t) => [t.symbol, t.factor]));
const of = (country: string | null, input = ci()) => strengthCombinations('eurocode', input, { categories: new Set(['A']) }, country);
const governing = (list: readonly LoadCombinationSpec[], effect: Record<string, number>) =>
  Math.max(...list.map((c) => c.terms.reduce((sum, t) => sum + t.factor * (effect[t.symbol] ?? 0), 0)));

describe('the expression each annex takes', () => {
  it.each(['DE', 'ES', 'IT', 'FR', 'AT', 'BE'])('%s combines by 6.10: the permanent load whole while the imposed one leads', (country) => {
    expect(of(country).combinations.map(factors)).toEqual([{ D: 1.35 }, { D: 1.35, L: 1.5 }, { D: 1, L: 1.5 }]);
  });

  it('a project that names no country, or one whose annex has no source, takes 6.10 and says so', () => {
    for (const [country, note] of [[null, 'loads.ec.combo.annexNone'], ['PT', 'loads.ec.combo.annexUnread']] as const) {
      const r = of(country);
      expect(r.combinations.map(factors)).toEqual(of('DE').combinations.map(factors));
      expect(r.notes.map((n) => n.key)).toContain(note);
      expect(r.refs[0]).toMatchObject({ clause: '6.4.3.2', label: 'eq. 6.10' });
    }
  });

  it.each([['PL', 1.1475, 1], ['CZ', 1.1475, 1], ['GR', 1.1475, 1], ['SE', 1.2015, 1], ['NO', 1.2015, 1], ['NL', 1.2015, 0.9], ['FI', 1.15, 0.9], ['DK', 1.1475, 0.9]] as const)(
    '%s combines by 6.10a and 6.10b, with %f on the permanent load while the imposed one leads and %f where it relieves', (country, lead, relieving) => {
      const r = of(country);
      expect(r.combinations.map(factors)).toEqual([{ D: 1.35 }, { D: 1.35, L: 1.05 }, { D: lead, L: 1.5 }, { D: relieving, L: 1.5 }]);
      expect(r.refs[0]).toMatchObject({ label: 'eq. 6.10a and 6.10b' });
    });

  it('the United Kingdom keeps its own annex, whatever the project names', () => {
    const uk = strengthCombinations('uk', ci(), { categories: new Set(['A']) }, 'DE');
    expect(uk.combinations.map(factors)).toContainEqual({ D: 1.24875, L: 1.5 });
    expect(uk.notes.some((n) => n.key.startsWith('loads.ec.combo.annex'))).toBe(false);
  });

  it('says what of the annex is left out, and where its choice was read', () => {
    const notes = (country: string) => of(country).notes.map((n) => n.key);
    expect(notes('DE')).toContain('loads.ec.combo.annexOf');
    expect(notes('DE')).not.toContain('loads.ec.combo.annexGuide');
    expect(notes('FR')).toContain('loads.ec.combo.annexGuide');
    expect(notes('IT')).toContain('loads.ec.combo.annexItaly');
  });

  it('every annex is of a country the Eurocodes serve here', () => {
    for (const country of Object.keys(ANNEXES)) expect(EUROCODE_COUNTRIES).toContain(country);
    const input = (annex: unknown) => ({ codeInputs: { en1990: { annex } } }) as unknown as LoadPlanInput;
    expect([annexCountry(input('DE')), annexCountry(input('GB')), annexCountry(input('constructor')), annexCountry(input(3)), annexCountry(undefined)]).toEqual(['DE', null, null, null, null]);
  });
});

describe('6.10 is never below 6.10a and 6.10b', () => {
  it('for every sign and share of the loads, wherever γG,inf is the same', () => {
    const all = ci({ S: true, W: true, H: true });
    const whole = of(null, all).combinations, pairs = ['PL', 'SE'].map((c) => of(c, all).combinations);
    for (let k = 0; k < 4000; k++) {
      const at = (n: number) => Math.sin((k + 1) * n * 12.9898) * 10;
      const effect = { D: at(1), H: at(2), L: at(3), S: at(5), W: at(7) };
      for (const pair of pairs) expect(governing(whole, effect)).toBeGreaterThanOrEqual(governing(pair, effect) - 1e-9);
    }
  });

  it('and is 10 % above them at D = 2.2 L, 13 % under the imposed load of a roof', () => {
    const short = (effect: Record<string, number>, input: CombinationInputs) => 1 - governing(of('PL', input).combinations, effect) / governing(of('DE', input).combinations, effect);
    expect(short({ D: 2.2222, L: 1 }, ci())).toBeCloseTo(0.1, 4);
    expect(short({ D: 7.4074, Lr: 1 }, ci({ L: false, Lr: true }))).toBeCloseTo(0.1304, 4);
  });
});

describe('a combination already written, read again by the annex', () => {
  it('6.10b takes the permanent load of 6.10 in Germany and of ξ = 0.89 in Sweden, and never less than it had', () => {
    const de = readToday('6.10b-L-1', 'eurocode', 'DE')!, se = readToday('6.10b-L-1', 'eurocode', 'SE')!, pl = readToday('6.10b-L-1', 'eurocode', 'PL')!;
    expect([de.rule, de.permanent(1.1475), de.permanent(1)]).toEqual(['6.10-L-1', 1.35, 1]);
    expect([se.rule, se.permanent(1.1475), se.permanent(1.35)]).toEqual(['6.10b-L-1', 1.2015, 1.35]);
    expect([pl.permanent(1.1475), pl.permanent(1)]).toEqual([1.1475, 1]);
    expect(readToday('6.10b-L-1-inf', 'eurocode', 'NL')!.permanent(1)).toBe(0.9);
    expect(readToday('6.12b-1', 'eurocode', 'NL')).toBeNull();
    expect(permanentRule('uk', 'DE').xi).toBe(0.925);
  });
});
