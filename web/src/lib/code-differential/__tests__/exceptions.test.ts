import { describe, expect, it } from 'vitest';
import { PIN_REL, VERDICTS, compare, factorsBySymbol, triage, verdictOf, type BankCase, type Expectation, type Known, type Observed, type ResultRow } from '../compare';
import { baselineOf, regressions, type Matrix, type MatrixCode } from '../matrix';

const ratio: Expectation = { quantity: 'interaction.ratio', kind: 'demand', unit: '-', value: 1.1685828295798362, tolRel: 0.025, clause: 'H1.1', source: 'aisc-360-22' };
const fails: Expectation = { quantity: 'member.verdict', kind: 'verdict', value: 'fail', clause: 'H1.1', source: 'aisc-360-22' };

const strut = (id: string, tier: 'fast' | 'nightly' = 'fast', expect: Expectation[] = [ratio, fails]): BankCase => ({
  id, area: 'steel', code: 'aisc360-22', group: 'interaction', tier, seed: tier === 'fast' ? null : 7,
  inputs: {}, hypotheses: ['one element'], load: {}, expect, checks: ['interaction'], evidence: 'numeric',
});

const ONE = strut('steel/beam-column-second-order/tube/aisc360-22');
const SPLIT = strut('steel/beam-column-second-order-split/tube/aisc360-22');
const RECORDED = 0.920125696536734;

const record = (rows: Known['rows'], more: Partial<Known> = {}): Known[] => [
  { id: 'D-4.interaction', quantity: 'interaction.ratio', outcome: 'unsafe', classification: 'product-defect', note: 'first-order moment', rows, ...more },
  { id: 'D-4.verdict', quantity: 'member.verdict', outcome: 'unsafe', classification: 'product-defect', note: 'passes at 0,92', rows: rows.map((r) => ({ case: r.case, observed: 'ok' })) },
];

const run = (cases: Array<[BankCase, Observed]>, known: Known[]) => {
  const rows = cases.flatMap(([c, o]) => compare(c, o));
  return { rows, ...triage(rows, known, new Set(cases.map(([c]) => c.id))) };
};

const DEFECT: Observed = { 'interaction.ratio': RECORDED, 'member.verdict': 'ok' };
const CONTROL: Observed = { 'interaction.ratio': 1.1686828, 'member.verdict': 'fail' };
const KNOWN = record([{ case: ONE.id, observed: RECORDED }]);

describe('a difference on record covers one case at one value', () => {
  it('accepts the recorded case at the recorded value, and the control that passes', () => {
    const t = run([[ONE, DEFECT], [SPLIT, CONTROL]], KNOWN);
    expect([t.unexpected, t.moved, t.stale]).toEqual([[], [], []]);
    expect(t.accepted.map((a) => a.known.id)).toEqual(['D-4.interaction', 'D-4.verdict']);
  });

  it('does not accept the same case getting worse', () => {
    const t = run([[ONE, { ...DEFECT, 'interaction.ratio': 0.5 }], [SPLIT, CONTROL]], KNOWN);
    expect(t.moved.map((m) => [m.known.id, m.recorded, m.row.observed])).toEqual([['D-4.interaction', RECORDED, 0.5]]);
  });

  it('nor getting better without going away: the record no longer describes it', () => {
    const t = run([[ONE, { ...DEFECT, 'interaction.ratio': 1.05 }]], KNOWN);
    expect(t.moved.map((m) => m.row.observed)).toEqual([1.05]);
  });

  it('nor changing side: a difference recorded as unsafe that turns conservative has moved', () => {
    const t = run([[ONE, { ...DEFECT, 'interaction.ratio': 1.4 }]], KNOWN);
    expect(t.moved.map((m) => [m.known.outcome, m.row.outcome])).toEqual([['unsafe', 'conservative']]);
  });

  it('nor keeping its value while the reference moves under it: the same 0,92 against another expected value is another difference', () => {
    const lower = strut(ONE.id, 'fast', [{ ...ratio, value: 0.8 }, fails]);
    const t = run([[lower, DEFECT]], KNOWN);
    expect(t.moved.map((m) => [m.known.id, m.known.outcome, m.row.outcome, m.row.observed])).toEqual([['D-4.interaction', 'unsafe', 'conservative', RECORDED]]);
  });

  it('takes floating-point noise for the same value, and nothing larger', () => {
    expect(run([[ONE, { ...DEFECT, 'interaction.ratio': RECORDED * (1 + PIN_REL / 10) }]], KNOWN).moved).toEqual([]);
    expect(run([[ONE, { ...DEFECT, 'interaction.ratio': RECORDED * (1 + PIN_REL * 10) }]], KNOWN).moved).toHaveLength(1);
  });

  it('does not let a new case in under an entry for another', () => {
    const other = strut('steel/beam-column-second-order/another-tube/aisc360-22');
    const t = run([[ONE, DEFECT], [other, DEFECT]], KNOWN);
    expect(t.unexpected.map((r) => `${r.case} · ${r.quantity}`)).toEqual([`${other.id} · interaction.ratio`, `${other.id} · member.verdict`]);
  });

  it('sees one failure replaced by another when the count is the same', () => {
    const other = strut('steel/beam-column-second-order/another-tube/aisc360-22');
    const t = run([[ONE, CONTROL], [other, DEFECT]], KNOWN);
    expect(t.stale.map((s) => s.case)).toEqual([ONE.id, ONE.id]);
    expect(t.unexpected).toHaveLength(2);
  });

  it('asks for the entry to be retired once the defect is gone, and the positive case goes on passing', () => {
    const fixed = run([[ONE, CONTROL], [SPLIT, CONTROL]], KNOWN);
    expect(fixed.stale.map((s) => s.id)).toEqual(['D-4.interaction', 'D-4.verdict']);
    const retired = run([[ONE, CONTROL], [SPLIT, CONTROL]], []);
    expect([retired.unexpected, retired.moved, retired.stale]).toEqual([[], [], []]);
    expect(retired.rows.every((r) => r.outcome === 'match')).toBe(true);
  });

  it('does not call stale a recorded case that this run did not execute', () => {
    expect(run([[SPLIT, CONTROL]], KNOWN).stale).toEqual([]);
  });
});

describe('a seeded case is covered by a pattern only within its bounds', () => {
  const capacity: Expectation = { quantity: 'compression.capacity', kind: 'resistance', unit: 'kN', value: 1000, tolRel: 0.01, clause: '6.3.1', source: 'en-1993-1-1-2005' };
  const tube = (id: string, tier: 'fast' | 'nightly') => ({ ...strut(id, tier, [capacity]), code: 'en1993-1-1' });
  const known: Known[] = [{
    id: 'tube-finish.capacity', quantity: 'compression.capacity', outcome: 'conservative', classification: 'different-hypothesis', note: 'curve c', rows: [],
    seeded: { case: 'steel/compression/HF*', codes: ['en1993-1-1'], diff: [-0.30, -0.01], why: 'curve c against curve a' },
  }];
  const seeded = tube('steel/compression/HFCHS-L5/half/en1993-1-1', 'nightly');

  it('inside the bounds', () => {
    expect(run([[seeded, { 'compression.capacity': 820 }]], known).unexpected).toEqual([]);
  });

  it('not below them: a larger gap than the cause explains is a new difference', () => {
    expect(run([[seeded, { 'compression.capacity': 600 }]], known).unexpected).toHaveLength(1);
  });

  it('not on the other side: the same pattern does not cover an unsafe value', () => {
    expect(run([[seeded, { 'compression.capacity': 1100 }]], known).unexpected.map((r) => r.outcome)).toEqual(['unsafe']);
  });

  it('not for another code, nor for a case of the fast tier', () => {
    expect(run([[{ ...seeded, code: 'aisc360-22' }, { 'compression.capacity': 820 }]], known).unexpected).toHaveLength(1);
    expect(run([[tube('steel/compression/HFCHS-L5/half/en1993-1-1', 'fast'), { 'compression.capacity': 820 }]], known).unexpected).toHaveLength(1);
  });

  it('a pattern for a verdict covers the one answer it names', () => {
    const passes: Expectation = { quantity: 'compression.verdict', kind: 'verdict', value: 'ok', clause: 'E3', source: 'aisc-360-22' };
    const refused: Known[] = [{ id: 'D-2.refused', quantity: 'compression.verdict', outcome: 'conservative', classification: 'product-defect', note: 'refuses', rows: [], seeded: { case: 'steel/*', observed: 'refused', why: 'GJ/r0²' } }];
    const c = strut('steel/compression/IPE300-L2.58/below/aisc360-22', 'nightly', [passes]);
    expect(run([[c, { 'compression.verdict': 'refused' }]], refused).unexpected).toEqual([]);
    expect(run([[c, { 'compression.verdict': 'fail' }]], refused).unexpected).toHaveLength(1);
  });
});

describe('the baseline names each recorded difference', () => {
  const code = (known: MatrixCode['known']): MatrixCode => ({
    option: 'aisc360-22', role: 'steel', jurisdiction: 'US', standard: 'aisc-360', edition: '2022', editionStatus: 'current',
    product: { state: 'experimental', maturity: 'UNSUPPORTED', offered: true, defaultFor: ['US'], inheritedBy: [], sheet: 'aisc360-22' },
    validation: { status: 'differential', label: '', pending: null }, coverage: { offered: ['interaction'], covered: ['interaction'], numerator: 1, denominator: 1 },
    evidence: { numeric: 2, boundary: 0, invalid: 0, missingData: 0 }, comparisons: { total: 4, match: 2, unsafe: 2, contained: 0, conservative: 0, indeterminate: 0, missing: 0, error: 0 },
    known, sources: [], documentary: 'none',
  });
  const matrix = (known: MatrixCode['known']) => ({ codes: [code(known)] }) as unknown as Matrix;
  const entry = (id: string) => [{ id: 'D-4.interaction', quantity: 'interaction.ratio', outcome: 'unsafe' as const, classification: 'product-defect' as const, note: '', rows: [{ case: id, expected: 1.17, observed: 0.92, diff: -0.21 }] }];

  it('so a different failure with the same count is a regression', () => {
    const baseline = baselineOf(matrix(entry(ONE.id)), []);
    expect(regressions(matrix(entry(ONE.id)), baseline)).toEqual([]);
    expect(regressions(matrix(entry('steel/beam-column-second-order/another-tube/aisc360-22')), baseline)).toEqual([
      'aisc360-22: a difference the baseline does not name: steel/beam-column-second-order/another-tube/aisc360-22 · interaction.ratio · unsafe',
    ]);
  });

  it('and one that goes away is not', () => {
    expect(regressions(matrix([]), baselineOf(matrix(entry(ONE.id)), []))).toEqual([]);
  });
});

describe('a gap in the evidence of a code is named by the baseline', () => {
  const code = (boundary: number, sources: string[]): Matrix => ({ codes: [{
    option: 'csa-s16', role: 'steel', validation: { status: 'differential' }, coverage: { covered: [] }, comparisons: { total: 4 }, known: [],
    evidence: { numeric: 2, boundary, invalid: 1, missingData: 0 }, sources: sources.map((access) => ({ access })),
  }] }) as unknown as Matrix;

  it('one that was not there is a regression, and one that closes is not', () => {
    const whole = code(1, ['text-read']), short = code(0, ['memory']);
    expect(baselineOf(short, []).entries['csa-s16']!.gaps).toEqual(['no pair of cases on both sides of a verdict', 'no source read against its text']);
    expect(regressions(short, baselineOf(whole, []))).toEqual([
      'csa-s16: a gap in its evidence the baseline does not name: no pair of cases on both sides of a verdict',
      'csa-s16: a gap in its evidence the baseline does not name: no source read against its text',
    ]);
    expect(regressions(whole, baselineOf(short, []))).toEqual([]);
  });

  it('so an entry written by hand without its gaps does not hide them', () => {
    const baseline = baselineOf(code(0, ['text-read']), []);
    baseline.entries['csa-s16']!.gaps = [];
    expect(regressions(code(0, ['text-read']), baseline)).toHaveLength(1);
  });
});

describe('a combination is read with the sign of each action', () => {
  const wanted: Expectation = { quantity: 'combinations.strength', kind: 'combination-set', required: [{ D: [1.4] }, { D: [0.9], W: [1.6] }], clause: '2.3.1', source: 'asce7-22' };
  const read = (...sets: Array<Array<[string, number]>>) => compare(strut('loads/building', 'fast', [wanted]), {
    'combinations.strength': sets.map((s) => factorsBySymbol(s.map(([symbol, factor]) => ({ symbol, factor })))),
  })[0]!;

  it('wind and earthquake count in either sense', () => {
    expect(read([['D', 1.4]], [['D', 0.9], ['W', -1.6]]).outcome).toBe('match');
    expect(factorsBySymbol([{ symbol: 'E', factor: 1 }, { symbol: 'E', factor: -0.3 }])).toEqual({ E: 1 });
  });

  it('a dead load that lifts is not the dead load the standard asks for', () => {
    expect(read([['D', -1.4]], [['D', 0.9], ['W', 1.6]])).toMatchObject({ outcome: 'unsafe', detail: 'absent: 1.4 D' });
  });

  it('nor are two dead loads that disagree', () => {
    expect(read([['D', 1.4], ['D', -1.4]], [['D', 0.9], ['W', 1.6]]).outcome).toBe('unsafe');
    expect(read([['D', 1.4], ['D', 0.9]], [['D', 0.9], ['W', 1.6]]).outcome).toBe('unsafe');
    expect(read([['D', 1.4], ['D', 1.4]], [['D', 0.9], ['W', 1.6]]).outcome).toBe('match');
  });
});

describe('a verdict is one of four answers, and they are not interchangeable', () => {
  const row = (expected: string, observed: unknown): ResultRow =>
    compare(strut('x', 'fast', [{ ...fails, value: expected }]), { 'member.verdict': observed as string })[0]!;

  it('classifies every pair', () => {
    const table = Object.fromEntries(VERDICTS.flatMap((e) => VERDICTS.map((o) => [`${e} → ${o}`, row(e, o).outcome])));
    expect(table).toEqual({
      'ok → ok': 'match', 'ok → fail': 'conservative', 'ok → withheld': 'conservative', 'ok → refused': 'conservative',
      'fail → ok': 'unsafe', 'fail → fail': 'match', 'fail → withheld': 'contained', 'fail → refused': 'contained',
      'withheld → ok': 'unsafe', 'withheld → fail': 'contained', 'withheld → withheld': 'match', 'withheld → refused': 'contained',
      'refused → ok': 'unsafe', 'refused → fail': 'contained', 'refused → withheld': 'contained', 'refused → refused': 'match',
    });
  });

  it('counts a withheld or refused answer apart from a failure that was checked', () => {
    const rows = [row('fail', 'fail'), row('fail', 'fail'), row('fail', 'withheld'), row('fail', 'refused'), row('fail', 'ok')];
    const count = (o: string) => rows.filter((r) => r.outcome === o).length;
    expect([count('match'), count('contained'), count('unsafe')]).toEqual([2, 2, 1]);
  });

  it('reads nothing as nothing, never as agreement', () => {
    expect(row('fail', undefined).outcome).toBe('missing');
    expect(row('fail', null).outcome).toBe('missing');
    expect(compare(strut('x', 'fast', [fails]), { error: 'the route threw' })[0]!.outcome).toBe('error');
  });

  it('rejects an answer it does not know, from the adapter or from the bank', () => {
    expect(row('fail', 'incomplete').outcome).toBe('error');
    expect(row('fail', 'not-ok').outcome).toBe('error');
    expect(() => row('not-ok', 'fail')).toThrow(/not one of/);
    expect(() => verdictOf('steelMember', 'pending')).toThrow(/unknown steelMember status/);
    expect(() => verdictOf('loadPlan', undefined)).toThrow(/unknown loadPlan status/);
    expect(verdictOf('steelMember', 'incomplete')).toBe('withheld');
    expect(verdictOf('concreteRow', 'warn')).toBe('ok');
    expect(verdictOf('loadPlan', 'BLOCKED')).toBe('refused');
  });
});

describe('a number is compared by what it is', () => {
  const one = (kind: Expectation['kind'], observed: unknown, value = 100) =>
    compare(strut('x', 'fast', [{ quantity: 'q', kind, value, tolRel: 0.01, clause: '-', source: 'statics' }]), { q: observed as number })[0]!.outcome;

  it('more resistance or less action is unsafe; the opposite is conservative', () => {
    expect([one('resistance', 102), one('resistance', 98), one('demand', 98), one('demand', 102), one('action', 98)]).toEqual(['unsafe', 'conservative', 'unsafe', 'conservative', 'unsafe']);
  });

  it('a geometry or a weight has no safe side', () => {
    expect([one('geometry', 102), one('neutral', 98)]).toEqual(['indeterminate', 'indeterminate']);
  });

  it('a value that is not finite was not read', () => {
    expect([one('resistance', Number.NaN), one('resistance', Number.POSITIVE_INFINITY), one('resistance', null), one('resistance', '100')]).toEqual(['missing', 'missing', 'missing', 'missing']);
  });

  it('the tolerance is the one of the row, at its edge and past it', () => {
    expect([one('resistance', 100.99), one('resistance', 101.02), one('resistance', 0.005, 0), one('resistance', 0.02, 0)]).toEqual(['match', 'unsafe', 'match', 'unsafe']);
  });
});
