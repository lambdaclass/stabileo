import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { BeamDemand, SectionEnv } from '../beam-row';
import type { ColumnDemand } from '../column-row';
import type { SlabDemand } from '../slab-row';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { faceBars } from '../bars';
import { SHEET_CODE_LIST, verifies, type BarGroup, type CheckLine, type ColumnAdopted, type SheetCode } from '../types';
import { deferred } from '../../utils/deferred';
import { barsArea, nominalMoment, type Layer } from './nominal-section';

const fmt = makeFmt('.');
const RUNS = { seed: 318, numRuns: Number(process.env.SOUNDNESS_RUNS ?? 40) };
const num = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const STEEL: Partial<Record<SheetCode, number>> = { 'en1992-1-1': 500, 'bs-en1992-1-1': 500, 'ce2021-concrete': 500, 'ntc2018-concrete': 450, 'nbr6118-2023': 500, 'is456-2000': 415, 'tcvn5574-2018': 400 };
const matOf = (code: SheetCode, concrete: number) => ({ fc: concrete, fy: STEEL[code] ?? 420 });
const ctxOf = (code: SheetCode, concrete: number) => ({ mat: matOf(code, concrete), cover: 0.03, stirrupDia: 8, tieDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const });

interface Beam { b: number; h: number; fc: number; pos: number; neg: number; v: number }
const beam: fc.Arbitrary<Beam> = fc.record({ b: fc.constantFrom(0.2, 0.25, 0.3, 0.4), h: fc.constantFrom(0.4, 0.5, 0.6, 0.75), fc: fc.constantFrom(25, 30, 35), pos: num(0.01, 0.13), neg: num(0.01, 0.13), v: num(0.1, 1.6) });
const beamDemand = (x: Beam, k = 1): BeamDemand => {
  const unit = x.fc * 1000 * x.b * (x.h - 0.06) ** 2, pos = k * x.pos * unit, neg = k * x.neg * unit;
  const sec = (at: number, p: number, n: number): SectionEnv => ({ x: at, pos: { value: p }, neg: { value: n }, nPos: 0, nNeg: 0 });
  const vu = k * x.v * 1000 * x.b * (x.h - 0.06);
  const combos = [{ combo: 'U', mStart: -neg, mSpan: pos, mEnd: -neg, mPos: pos, mNeg: neg, xPos: 3, xNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: vu, nV: 0, t: 0 }];
  return { key: 'beam:1:0', name: 'V1', length: 6, b: x.b, h: x.h, start: sec(0, 0, neg), span: sec(3, pos, 0), end: sec(6, 0, neg), negAny: { value: neg }, nNegAny: 0, vu: { value: vu }, nAtV: 0, tu: { value: 0 }, combos };
};
/** Lines on loads the sample does not give: service combinations. */
/** The face steel of a deep TS 500 web is asked for apart: no proposal carries it. */
const failing = (lines: readonly CheckLine[]) => lines.filter((l) => !l.ok && !/NoService$|ts500\.v\.skin$/.test(l.label)).map((l) => l.label);
/** Once a load fails the bars, no larger one lets them pass. */
const failsForGood = (ratios: readonly number[]) => ratios.every((r, i) => i === 0 || ratios[i - 1]! <= 1.0001 || r > 1);
const LOADS = [0.6, 0.8, 1, 1.15, 1.4, 1.8, 2.4, 3.2];

describe.each(SHEET_CODE_LIST)('%s: beams', (code) => {
  const rows = deferred(() => fc.sample(beam, RUNS).map((x) => ({ x, r: rulesFor(code).beamRow(beamDemand(x), ctxOf(code, x.fc), undefined, fmt) })));
  const each = (check: (x: Beam, r: ReturnType<typeof rows>[number]['r']) => void) => rows().forEach(({ x, r }) => { try { check(x, r); } catch (e) { throw new Error(`${JSON.stringify(x)}\n${(e as Error).message}`); } });

  it('the bars proposed verify', () => {
    each((_x, r) => { expect(failing(r.verifications)).toEqual([]); if (r.verifications.every((l) => l.ok)) expect(verifies(r.status)).toBe(true); });
  });

  it('no design moment passes what equilibrium gives the bars, nor falls under six tenths of what it gives the tension face alone', () => {
    each((x, r) => {
      expect(r.flexure.some((f) => f.mu > 0)).toBe(true);
      for (const f of r.flexure.filter((q) => q.mu > 1e-6)) {
        const bars = r.adopted.at?.[f.section] ?? r.adopted;
        const [tension, compression] = f.sign === 'pos' ? [bars.bottom, bars.top] : [bars.top, bars.bottom];
        const bar = (g: readonly BarGroup[]) => faceBars(g, x.b, 0.03, r.adopted.stirrups.dia);
        const face = bar(tension).map((q) => ({ depth: x.h - q.depth, area: barsArea(1, q.dia) }));
        const layers = [...face, ...bar(compression).map((q) => ({ depth: q.depth, area: barsArea(1, q.dia) }))];
        const nominal = nominalMoment(x.b, x.h, layers, x.fc, matOf(code, x.fc).fy)!;
        expect(f.phiMn / nominal, `${f.section} ${f.sign}`).toBeLessThan(1);
        const alone = nominalMoment(x.b, x.h, face, x.fc, matOf(code, x.fc).fy)!;
        expect(f.phiMn / Math.min(nominal, alone), `${f.section} ${f.sign}`).toBeGreaterThan(0.6);
        expect(f.ok).toBe(f.mu <= f.phiMn * (1 + 1e-6));
      }
    });
  });

  it('a load that fails the bars fails them however much it grows, and one past equilibrium always does', () => {
    each((x, r) => {
      const read = LOADS.map((k) => rulesFor(code).beamRow(beamDemand(x, k), ctxOf(code, x.fc), r.adopted, fmt));
      expect(failsForGood(read.map((q) => Math.max(...q.flexure.map((f) => f.mu / f.phiMn))))).toBe(true);
      expect(failsForGood(read.map((q) => q.combos.rows[0]!.ratio ?? 0))).toBe(true);
      const k = 1.8 * Math.max(...r.flexure.filter((f) => f.mu > 1e-6).map((f) => f.phiMn / f.mu));
      expect(rulesFor(code).beamRow(beamDemand(x, k), ctxOf(code, x.fc), r.adopted, fmt).status).toBe('fail');
    });
  });

  it('reads the bars where they stand, however they are written', () => {
    const x: Beam = { b: 0.25, h: 0.5, fc: 30, pos: 0.1, neg: 0.03, v: 0.4 };
    const read = (bottom: BarGroup[]) => rulesFor(code).beamRow(beamDemand(x), ctxOf(code, 30), { bottom, top: [{ count: 2, dia: 16 }], stirrups: { dia: 8, legs: 2, spacing: 0.15 } }, fmt).flexure.find((f) => f.sign === 'pos' && f.mu > 1e-6)!;
    const row = faceBars([{ count: 7, dia: 20 }], x.b, 0.03, 8).filter((q) => q.row === 0).length;
    expect(row).toBeLessThan(7);
    expect(read([{ count: 7, dia: 20 }]).phiMn).toBeCloseTo(read([{ count: row, dia: 20 }, { count: 7 - row, dia: 20 }]).phiMn, 6);
  });

  it('answers a load a thousand times too large, a slip of units, with a refusal', () => {
    const [x] = rows().map((q) => q.x);
    expect(rulesFor(code).beamRow(beamDemand(x!, 1000), ctxOf(code, x!.fc), undefined, fmt).status).toBe('fail');
  });
});

interface Column { b: number; h: number; fc: number; n: number; e: number }
const column: fc.Arbitrary<Column> = fc.record({ b: fc.constantFrom(0.3, 0.4, 0.5), h: fc.constantFrom(0.3, 0.4, 0.6), fc: fc.constantFrom(25, 30, 35), n: num(0.05, 0.42), e: num(0.02, 0.25) });
const columnDemand = (x: Column, k = 1): ColumnDemand => {
  const pu = k * x.n * x.fc * 1000 * x.b * x.h, m = pu * x.e * x.h;
  return { key: 'column:1:0', name: 'C1', b: x.b, h: x.h, length: 3, lu: 2.5, psiTop: 1, psiBot: 1, cases: [{ combo: 'U', pu, puMin: pu, puD: 0.6 * pu, mxTop: m, mxBot: -m, myTop: 0, myBot: 0, vx: m / 2, vy: 0 }] };
};
/** The bars across the depth h the moment about x bends: corners and those along b at both faces, those along h between. */
function columnLayers(a: ColumnAdopted, h: number): Layer[] {
  const d1 = 0.03 + a.tieDia / 1000 + a.corner / 2000;
  const face = barsArea(2, a.corner) + barsArea(a.nx, a.dx);
  const inner = Array.from({ length: a.ny }, (_, i) => ({ depth: d1 + (h - 2 * d1) * (i + 1) / (a.ny + 1), area: barsArea(2, a.dy) }));
  return [{ depth: d1, area: face }, ...inner, { depth: h - d1, area: face }];
}

describe.each(SHEET_CODE_LIST)('%s: columns', (code) => {
  const rows = deferred(() => fc.sample(column, RUNS).map((x) => ({ x, r: rulesFor(code).columnRow(columnDemand(x), ctxOf(code, x.fc), undefined, fmt) })));
  const each = (check: (x: Column, r: ReturnType<typeof rows>[number]['r']) => void) => rows().forEach(({ x, r }) => { try { check(x, r); } catch (e) { throw new Error(`${JSON.stringify(x)}\n${(e as Error).message}`); } });

  it('one that verifies stands inside what equilibrium gives its bars, and one that needs more steel than fits says it fails', () => {
    let read = 0;
    each((x, r) => {
      if (!verifies(r.status)) { expect(r.req.impossible || failing(r.verifications).length > 0).toBe(true); return; }
      read++;
      const k = columnDemand(x).cases[0]!, m = nominalMoment(x.b, x.h, columnLayers(r.adopted, x.h), x.fc, matOf(code, x.fc).fy, k.pu);
      expect(m).not.toBeNull();
      expect(Math.abs(k.mxTop) / m!).toBeLessThan(0.95);
      expect(r.checks.ratio).toBeLessThanOrEqual(1 + 1e-6);
      expect(Number.isFinite(r.checks.ratio)).toBe(true);
    });
    expect(read).toBeGreaterThan(rows().length / 2);
  });

  it('a load that fails the bars fails them however much it grows, and eight times it always does', () => {
    each((x, r) => {
      const at = (k: number) => rulesFor(code).columnRow(columnDemand(x, k), ctxOf(code, x.fc), r.adopted, fmt);
      expect(failsForGood(LOADS.map((k) => at(k).checks.ratio))).toBe(true);
      if (x.n > 0.25) expect(at(8).status).toBe('fail');
    });
  });
});

interface Slab { h: number; fc: number; m: number; my: number }
const slab: fc.Arbitrary<Slab> = fc.record({ h: fc.constantFrom(0.12, 0.15, 0.2, 0.25), fc: fc.constantFrom(25, 30), m: num(0.005, 0.1), my: num(0.005, 0.1) });
const slabDemand = (x: Slab): SlabDemand => {
  const unit = x.fc * 1000 * (x.h - 0.04) ** 2;
  const m = { bottomX: { value: x.m * unit }, bottomY: { value: x.my * unit }, topX: { value: x.my * unit }, topY: { value: x.m * unit } };
  return { key: 'slab:1', name: 'L1', lx: 4, ly: 5, h: x.h, m };
};

describe.each(SHEET_CODE_LIST)('%s: slabs', (code) => {
  it('every face carries its moment with steel equilibrium accounts for', () => {
    fc.sample(slab, RUNS).forEach((x) => {
      const r = rulesFor(code).slabRow(slabDemand(x), { mat: matOf(code, x.fc), cover: 0.02, diameters: [8, 10, 12, 16, 20] }, undefined, fmt);
      for (const face of ['bottomX', 'bottomY', 'topX', 'topY'] as const) {
        const g = r.adopted[face], mu = slabDemand(x).m[face].value;
        const nominal = nominalMoment(1, x.h, [{ depth: x.h - 0.02 - g.dia / 2000, area: barsArea(1 / g.spacing, g.dia) }], x.fc, matOf(code, x.fc).fy)!;
        expect(mu / nominal, `${JSON.stringify(x)} ${face} Ø${g.dia}/${g.spacing}`).toBeLessThan(0.95);
      }
    });
  });
});
