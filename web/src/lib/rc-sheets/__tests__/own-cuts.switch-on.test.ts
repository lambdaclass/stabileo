import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import type { LineAdopted, LineLayout } from '../beam-line';
import type { BeamDemand, SectionEnv } from '../beam-row';
import { rulesFor } from '../codes';
import { cutHandles, snapCut } from '../line-edit';
import { makeFmt } from '../format';
import type { SheetCode } from '../types';

const fmt = makeFmt('.');
const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000', 'is456-2000', 'nbr6118-2023', 'tcvn5574-2018'];
const RUNS = { numRuns: 15, seed: 20261228 };
const L = 6, N = 2, H = 0.5, C = 0.2;
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [12, 16, 20, 25], torsion: 'equilibrium' as const };
const column = { kind: 'column' as const, half: C };

/** Two equal spans under w, clamped at the outer columns: M = w·(L·x/2 − x²/2 − L²/12) in each. */
const moment = (w: number, x: number) => w * ((L * x) / 2 - (x * x) / 2 - (L * L) / 12);
const stations = (w: number) => Array.from({ length: 61 }, (_, i) => { const x = (L * i) / 60, m = moment(w, x); return { x, pos: Math.max(0, m), neg: Math.max(0, -m), v: Math.abs(w * (L / 2 - x)) }; });

function lineOf(code: SheetCode, w: number, adopted?: LineAdopted): LineLayout {
  const env = stations(w), at = (i: number): SectionEnv => ({ x: env[i]!.x, pos: { value: env[i]!.pos }, neg: { value: env[i]!.neg }, nPos: 0, nNeg: 0 });
  const rules = rulesFor(code);
  const rows = Array.from({ length: N }, (_, k) => {
    const d: BeamDemand = {
      key: `beam:1:${k}`, name: `V1-${k + 1}`, length: L, b: 0.25, h: H, start: at(0), span: at(30), end: at(60),
      negAny: { value: env[0]!.neg }, nNegAny: 0, vu: { value: env[0]!.v }, nAtV: 0, tu: { value: 0 }, combos: [], env,
      supportHalf: { start: C, end: C }, ends: { start: column, end: column },
      line: { group: 1, index: k, spans: N, startNode: k + 1, endNode: k + 2, lineName: 'V1' },
    };
    return rules.beamRow(d, ctx, undefined, fmt);
  });
  return rules.beamLine(rows, ctx, adopted, fmt);
}

/** Extra bars at every support and span, over light runs that need them. */
const BARS: LineAdopted = {
  bottom: { count: 2, dia: 12 }, top: { count: 2, dia: 12 },
  supportTop: Array.from({ length: N + 1 }, () => ({ count: 2, dia: 16 })), spanBottom: Array.from({ length: N }, () => ({ count: 1, dia: 16 })),
  stirrups: Array.from({ length: N }, () => ({ legs: 2, dia: 8, spacing: 0.15 })),
};
const W = 32;
const checkOf = (l: LineLayout, name: string) => l.verifications.find((v) => v.label === name);
const support = (l: LineLayout, j: number) => l.bars.filter((b) => b.kind === 'support' && b.at?.includes(j));
const spanBar = (l: LineLayout, k: number) => l.bars.find((b) => b.kind === 'span' && b.at?.[0] === k)!;
const without = (l: LineLayout) => l.verifications.filter((v) => v.label !== 'rcSheets.v.lineOwnCut');

/** The ends the code's rules set, written as if by hand. */
function asOwn(l: LineLayout): LineAdopted {
  const mid = support(l, 1)[0]!, first = support(l, 0)[0]!, last = support(l, N)[0]!;
  return {
    ...BARS,
    cuts: {
      top: [{ after: first.to }, { before: L - mid.from, after: mid.to - L }, { before: N * L - last.from }],
      bottom: Array.from({ length: N }, (_, k) => ({ from: spanBar(l, k).from - k * L, to: spanBar(l, k).to - k * L })),
    },
  };
}

describe.each(CODES)('bar ends set by hand under %s', (code) => {
  const auto = lineOf(code, W, BARS);

  it('change nothing where they are the ends the code sets', () => {
    const own = lineOf(code, W, asOwn(auto));
    expect(own.bars.map(({ mark, from, to, bars }) => ({ mark, from: from.toFixed(6), to: to.toFixed(6), bars })))
      .toEqual(auto.bars.map(({ mark, from, to, bars }) => ({ mark, from: from.toFixed(6), to: to.toFixed(6), bars })));
    expect(without(own).map((v) => [v.label, v.ok])).toEqual(without(auto).map((v) => [v.label, v.ok]));
    expect(own.envelope).toEqual(auto.envelope);
    expect(own.ownCuts?.length ?? 0).toBe(auto.cutoffs.length);
    expect(checkOf(own, 'rcSheets.v.lineOwnCut')?.ok).toBe(auto.cutoffs.length ? true : undefined);
    expect(auto.ownCuts).toBeUndefined();
  });

  it('both at the same section keep the bar drawn, and report it and not the one before', () => {
    const l = lineOf(code, W, { ...BARS, cuts: { bottom: [null, { from: 5.99, to: 0.01 }] } } as unknown as LineAdopted);
    const [first, second] = [spanBar(l, 0), spanBar(l, 1)];
    expect(second, 'the bar of the second span').toBeDefined();
    expect(second.to - second.from).toBeGreaterThan(0.04);
    expect(second.peak! - L).toBeCloseTo(spanBar(auto, 1).peak! - L, 9);
    expect(first.peak).toBeCloseTo(spanBar(auto, 0).peak!, 9);
    expect(new Set((l.ownCuts ?? []).map((c) => c.mark))).toEqual(new Set([second.mark]));
    expect(checkOf(l, 'rcSheets.v.lineOwnCut')!.ok).toBe(false);
  });

  it('stay where they are put, and pass only at or past the shortest the rules allow', () => {
    fc.assert(fc.property(fc.integer({ min: 4, max: 59 }), fc.integer({ min: 0, max: 29 }), (reach, start) => {
      const after = reach / 10, from = start / 10;
      const l = lineOf(code, W, { ...BARS, cuts: { top: [null, { after }], bottom: [{ from }] } });
      expect(support(l, 1).some((b) => Math.abs(b.to - (L + after)) < 1e-9)).toBe(true);
      expect(spanBar(l, 0).from).toBeCloseTo(from, 9);
      const cuts = l.ownCuts ?? [];
      const check = checkOf(l, 'rcSheets.v.lineOwnCut');
      expect(check?.ok ?? true).toBe(cuts.every((c) => c.placed >= c.needed - 1e-6));
      for (const c of cuts) expect(l.bars.some((b) => b.mark === c.mark && (Math.abs(b.from - c.x) < 1e-9 || Math.abs(b.to - c.x) < 1e-9))).toBe(true);
      if (l.status !== 'fail') for (const e of l.envelope) { expect(e.pos).toBeLessThanOrEqual(e.phiPos + 1e-6); expect(e.neg).toBeLessThanOrEqual(e.phiNeg + 1e-6); }
    }), RUNS);
  });

  it('add strength wherever a bar is made longer, never take it', () => {
    fc.assert(fc.property(fc.integer({ min: 4, max: 40 }), fc.integer({ min: 1, max: 15 }), (reach, more) => {
      const at = (after: number) => lineOf(code, W, { ...BARS, cuts: { top: [null, { after }] } }).envelope;
      const short = at(reach / 10), long = at((reach + more) / 10);
      short.forEach((e, i) => expect(long[i]!.phiNeg).toBeGreaterThanOrEqual(e.phiNeg - 1e-6));
    }), RUNS);
  });

  it('fail when a bar stops before its moment lets it', () => {
    const l = lineOf(code, W, { ...BARS, cuts: { top: [null, { after: C + 0.1 }] } });
    expect(l.status).toBe('fail');
    expect(checkOf(l, 'rcSheets.v.lineOwnCut')).toMatchObject({ ok: false });
    expect(checkOf(l, 'rcSheets.v.lineOwnCut')!.ratio).toBeGreaterThan(1);
  });

  it('leave a bar to take hold of, with its own warning, when both ends are put at the support', () => {
    const l = lineOf(code, W, { ...BARS, cuts: { top: [null, { before: 0, after: 0 }] } });
    const bar = support(l, 1)[0]!;
    expect(bar.to - bar.from).toBeCloseTo(0.1, 9);
    expect(l.ownCuts!.filter((c) => c.face === 'top').map((c) => c.mark)).toEqual([bar.mark, bar.mark]);
    expect(checkOf(l, 'rcSheets.v.lineOwnCut')).toMatchObject({ ok: false });
    for (const h of cutHandles(l).filter((x) => x.kind === 'support' && x.at === 1)) expect(snapCut(l, h, L)).toBeCloseTo(h.side ? L + 0.05 : L - 0.05, 9);
  });

  it('run through the span when put at its far end', () => {
    const l = lineOf(code, W, { ...BARS, cuts: { bottom: [{ from: 0, to: L }] } });
    expect(spanBar(l, 0)).toMatchObject({ from: 0, to: L });
    expect(l.cutoffs.some((c) => c.mark === spanBar(l, 0).mark)).toBe(false);
  });
});

describe('the shortest reach over a support, by hand (CIRSOC 201-2025)', () => {
  it('is d past the section the continuous bars can carry alone, short of the one-third rule', () => {
    const l = lineOf('cirsoc201-2025', W, { ...BARS, cuts: { top: [null, { after: 1 }] } });
    const cut = l.ownCuts!.find((c) => c.face === 'top')!;
    const d = H - 0.025 - 0.008 - 0.016 / 2;
    const zero = L / 2 - L / Math.sqrt(12);
    const third = zero + Math.max(d, 12 * 0.016, (L - 2 * C) / 16);
    expect((2 * 1.131) / (2 * 1.131 + 2 * 2.011)).toBeGreaterThan(1 / 3);
    const cont = l.envelope.find((e) => Math.abs(e.x - 3) < 1e-9)!.phiNeg;
    const need = stations(W).filter((e) => e.x <= zero && e.neg > cont).at(-1)!.x;
    expect(cont).toBeCloseTo(0.9 * 2.262e-4 * 420e3 * (H - 0.025 - 0.008 - 0.006 - (2.262e-4 * 420) / (2 * 0.85 * 25 * 0.25)), -1);
    expect(Math.abs(cut.needed - (need + d))).toBeLessThan(0.01);
    expect(cut.needed).toBeLessThan(third);
  });

  it('takes the one-third rule where a third of the steel must reach past the point of inflection', () => {
    const l = lineOf('cirsoc201-2025', W, { ...BARS, supportTop: BARS.supportTop.map(() => ({ count: 3, dia: 16 })), cuts: { top: [null, { after: 1 }] } });
    const cut = l.ownCuts!.find((c) => c.face === 'top')!;
    const zero = stations(W).find((e) => e.neg <= 1e-6)!.x;
    expect((2 * 1.131) / (2 * 1.131 + 3 * 2.011)).toBeLessThan(1 / 3);
    expect(cut.needed).toBeCloseTo(zero + H - 0.025 - 0.008 - 0.016 / 2, 1);
  });
});
