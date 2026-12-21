import { describe, it, expect, vi } from 'vitest';
import * as kernel from '../../engine/codes/argentina/cirsoc201-beam-kernel';
import { beamRow, beamSpanScope, type BeamDemand, type BeamEnd, type SectionEnv } from '../beam-row';
import { rulesFor } from '../codes';
import { CIRSOC_LINE, beamLine, splicePieces, type LineAdopted } from '../beam-line';
import { barArea, groupsArea } from '../bars';
import { makeFmt } from '../format';

const fmt = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const sec = (x: number, pos: number, neg: number, n = 0): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: n, nNeg: n });

/** Fixed-ended spans under w kN/m, each its own row; `n` the axial force with every moment, kN (+ compression). */
function rows(o: { spans?: number; L?: number; w?: number; n?: number; end?: BeamEnd } = {}) {
  const { spans = 1, L = 5, w = 40, n = 0, end = { kind: 'column', half: 0.2 } } = o;
  return Array.from({ length: spans }, (_, k) => {
    const env = Array.from({ length: 21 }, (_, i) => {
      const x = (i * L) / 20, m = (w * x * (L - x)) / 2 - (w * L * L) / 12;
      return { x, pos: Math.max(0, m), neg: Math.max(0, -m), v: Math.abs(w * (L / 2 - x)), nPos: n, nNeg: n, nV: n };
    });
    const d: BeamDemand = {
      key: `beam:1:${k}`, name: `V1-${k + 1}`, length: L, b: 0.25, h: 0.5,
      start: sec(0, 0, (w * L * L) / 12, n), span: sec(L / 2, (w * L * L) / 24, 0, n), end: sec(L, 0, (w * L * L) / 12, n),
      negAny: { value: (w * L * L) / 12 }, nNegAny: n, vu: { value: (w * L) / 2 }, nAtV: n, tu: { value: 0 }, combos: [], env,
      supportHalf: { start: end.half, end: end.half }, ends: { start: k === 0 ? end : { kind: 'column', half: 0.2 }, end: k === spans - 1 ? end : { kind: 'column', half: 0.2 } },
      line: { group: 1, index: k, spans, startNode: k, endNode: k + 1, lineName: 'V1' },
    };
    return beamRow(d, ctx, undefined, fmt);
  });
}

describe('a continuous beam line', () => {
  it.each(['cirsoc201-2025', 'aci318-19'] as const)('%s reuses the matching span check once and still checks deflection', (code) => {
    const rules = rulesFor(code);
    const scope = beamSpanScope();
    const data = rows({ spans: 2 });
    const line = rules.beamLine(data, scope(ctx), undefined, fmt);
    const d = data[0]!.demand, a = line.spanAdopted[0]!;
    const expected = rules.beamRow(d, ctx, a, fmt);
    expect(expected.verifications.some(v => v.label.startsWith('rcSheets.v.deflection'))).toBe(true);
    const sections = vi.spyOn(kernel, 'evaluateBeamSections');
    try {
      const row = rules.beamRow(d, scope({ ...ctx }), a, fmt);
      expect(row).toStrictEqual(expected);
      expect(row.adopted).toBe(a);
      expect(sections).not.toHaveBeenCalled();
      expect(rules.beamRow(d, scope(ctx), a, fmt)).toStrictEqual(expected);
      expect(sections).toHaveBeenCalled();
    } finally {
      sections.mockRestore();
    }
  });

  it('passes the adopted cage and formatter to a code-specific span verifier', () => {
    const spans = rows({ spans: 2 });
    const checked = new Set<string>();
    const line = beamLine(spans, ctx, undefined, fmt, {
      ...CIRSOC_LINE,
      spanRow(d, c, a, format) {
        expect(format).toBe(fmt);
        expect(a.stirrups.dia).toBeGreaterThan(0);
        checked.add(d.key);
        return beamRow(d, c, a, format);
      },
    });
    expect(checked).toEqual(new Set(spans.map(s => s.key)));
    expect(line).toStrictEqual(beamLine(spans, ctx, undefined, fmt));
  });

  it('known wrong result: #2670 reads each station\'s capacity with the axial force that comes with its moment', () => {
    const plain = beamLine(rows(), ctx, undefined, fmt);
    const pulled = beamLine(rows({ n: -300 }), ctx, plain.adopted, fmt);
    const mid = (l: typeof plain) => l.envelope.find((e) => Math.abs(e.x - 2.5) < 1e-9)!;
    const data = rows();
    for (const p of data[0]!.demand.env!) {
      if (p.x === 2.5) p.nPos = -300;
      if (p.x === 0.25) p.nNeg = -300;
    }
    const mixed = beamLine(data, ctx, plain.adopted, fmt);
    for (const [i, e] of mixed.envelope.entries()) {
      expect(e.phiPos).toBeCloseTo((e.x === 2.5 ? pulled : plain).envelope[i]!.phiPos, 9);
      expect(e.phiNeg).toBeCloseTo((e.x === 0.25 ? pulled : plain).envelope[i]!.phiNeg, 9);
    }
    expect(mid(pulled).phiPos).toBeLessThan(mid(plain).phiPos - 10);
  });

  it('credits a hooked end only with what it develops between the hook and the support face', () => {
    const a: LineAdopted = { bottom: { count: 2, dia: 12 }, top: { count: 2, dia: 16 }, supportTop: [{ count: 2, dia: 16 }, { count: 2, dia: 16 }], spanBottom: [{ count: 0, dia: 12 }] };
    const narrow = beamLine(rows({ end: { kind: 'beam', half: 0.1 } }), ctx, a, fmt);
    const hooks = narrow.verifications.find((v) => v.label === 'rcSheets.v.lineHooks')!;
    expect(hooks.ok).toBe(false);
    expect(hooks.demand).toMatch(/ldh Ø16/);
    expect(narrow.verifications.find((v) => v.label === 'rcSheets.v.lineEnvelope')!.ok).toBe(false);
    const wide = beamLine(rows({ end: { kind: 'column', half: 0.3 } }), ctx, a, fmt);
    expect(wide.verifications.find((v) => v.label === 'rcSheets.v.lineHooks')!.ok).toBe(true);
  });

  it('keeps bars of different diameters at a section apart, with their own areas', () => {
    const r = rows({ spans: 2 });
    const a: LineAdopted = {
      bottom: { count: 2, dia: 16 }, top: { count: 2, dia: 12 },
      supportTop: [{ count: 2, dia: 16 }, { count: 3, dia: 12 }, { count: 2, dia: 16 }], spanBottom: [{ count: 0, dia: 16 }, { count: 0, dia: 16 }],
      bent: [{ count: 1, dia: 20 }, { count: 1, dia: 20 }],
    };
    const l = beamLine(r, ctx, a, fmt);
    const top = l.spanAdopted[0]!.at!.end!.top;
    expect(top.map((g) => g.dia).sort()).toEqual([12, 20]);
    expect(groupsArea(top)).toBeCloseTo(5 * barArea(12) + 2 * barArea(20), 9);
  });

  it('fails the line when the stirrups of a zone do not carry the shear there', () => {
    const plain = beamLine(rows({ w: 120 }), ctx, undefined, fmt);
    expect(plain.verifications.find((v) => v.label === 'rcSheets.v.lineShear')!.ok).toBe(true);
    const sparse = beamLine(rows({ w: 120 }), ctx, { ...plain.adopted, stirrups: [{ dia: 6, legs: 2, spacing: 0.3 }] }, fmt);
    const v = sparse.verifications.find((x) => x.label === 'rcSheets.v.lineShear')!;
    expect(v.ok).toBe(false);
    expect(v.ratio!).toBeGreaterThan(1);
    expect(sparse.status).toBe('fail');
  });

  it('laps a 15 m run of three 5 m spans so that every piece fits a 12 m bar', () => {
    const l = beamLine(rows({ spans: 3 }), ctx, undefined, fmt);
    const run = l.bars.find((b) => b.kind === 'continuous' && b.face === 'bottom')!;
    const laps = l.splices.filter((s) => s.mark === run.mark);
    expect(laps.length).toBeGreaterThan(0);
    const lap = laps[0]!.length, xs = [...new Set(laps.map((s) => s.x))];
    const stagger = laps.length > 1 ? Math.abs(laps[1]!.x - laps[0]!.x) / 2 : 0;
    const centres = laps.length > 1 ? [(laps[0]!.x + laps[1]!.x) / 2] : xs;
    expect(Math.max(...splicePieces(run.shape, lap, centres, stagger))).toBeLessThanOrEqual(12 + 1e-6);
    expect(l.verifications.find((v) => v.label === 'rcSheets.v.lineSplices')!.ok).toBe(true);
  });
});

it.each(['aci318-19', 'cirsoc201-2025', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000'] as const)('known wrong result: #2670 %s beam lines withhold verification for unseen span stations and unproved hangers', async code => {
  const { rulesFor } = await import('../codes');
  const line = rulesFor(code).beamLine;
  const full = rows({ spans: 2 });
  const control = line(full, ctx, undefined, fmt);
  expect(control.verifications.some(v => v.label === 'rcSheets.v.lineShear' && v.ok)).toBe(true);
  for (const samples of [[], [full[1]!.demand.env![0]!]]) {
    const incomplete = [full[0]!, { ...full[1]!, demand: { ...full[1]!.demand, env: samples } }];
    const r = line(incomplete, ctx, control.adopted, fmt);
    expect(r.verifications.find(v => v.label === 'rcSheets.v.lineStations' && v.demand?.includes(full[1]!.name))?.ok).toBe(false);
    expect(r.status).toBe('fail');
  }
  const hung = line(rows({ end: { kind: 'beam', half: 0.25 } }), ctx, undefined, fmt);
  expect(hung.hangers.length).toBeGreaterThan(0);
  expect(hung.verifications.find(v => v.label === 'rcSheets.v.lineHangers')?.ok).toBe(false);
  expect(hung.status).toBe('fail');
});

it('known wrong result: #2670 line utilization reports the governing verified ratio, including shear', () => {
  const data = rows({ w: 120 }), seed = beamLine(data, ctx, undefined, fmt);
  const sparse = beamLine(data, ctx, { ...seed.adopted, stirrups: [{ dia: 6, legs: 2, spacing: 0.3 }] }, fmt);
  const shear = sparse.verifications.find(v => v.label === 'rcSheets.v.lineShear')!;
  const flexure = sparse.verifications.find(v => v.label === 'rcSheets.v.lineEnvelope')!;
  expect(shear.ratio!).toBeGreaterThan(flexure.ratio!);
  expect(sparse.utilization).toBe(Math.max(...sparse.verifications.map(v => v.ratio ?? 0)));
});

it('known wrong result: #2670 the final hoop determines both the longitudinal elevation and its reach into each support', () => {
  const data = rows(), support = data[0]!.demand.ends!.start;
  const a = beamLine(data, ctx, undefined, fmt).adopted;
  const code = { ...CIRSOC_LINE, shear: (_c: typeof ctx, _q: unknown, st: { dia: number }) => ({ design: st.dia > 8 ? 1000 : 0, nominal: 1000 }) };
  const sized = beamLine(data, { ...ctx, tieDiameters: [8, 10, 12] }, undefined, fmt, code);
  expect(sized.adopted.stirrups![0]!.dia).toBeGreaterThan(8);
  const verify = beamLine(data, ctx, sized.adopted, fmt, code);
  expect(sized.bars).toEqual(verify.bars);
  expect(sized.envelope).toEqual(verify.envelope);
  for (const dia of [8, 12]) {
    const r = beamLine(data, ctx, { ...a, stirrups: [{ legs: 2, dia, spacing: 0.1 }] }, fmt);
    const bottom = r.bars.find(b => b.face === 'bottom' && b.kind === 'continuous')!;
    expect(bottom.from).toBeCloseTo(-(support.half - ctx.cover - dia / 1000 - 0.016), 12);
    expect(Math.min(...bottom.shape.pts.map(p => p[1]))).toBeCloseTo(ctx.cover + dia / 1000 + bottom.bars.dia / 2000, 12);
  }
});

it.each(['aci318-19', 'cirsoc201-2025', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000'] as const)('known wrong result: #2670 %s withholds fabrication of a straight cage that crosses a soffit step or opposing layers', async code => {
  const { rulesFor } = await import('../codes');
  const { bendingSchedule } = await import('../schedule/schedule');
  const { fabricationReady } = await import('../schedule/exports');
  const line = rulesFor(code).beamLine, data = rows({ spans: 2, w: 4 });
  const make = (h: number[], count: number) => {
    const r = data.map((row, i) => ({ ...row, h: h[i]!, demand: { ...row.demand, h: h[i]! } }));
    const bars = { count, dia: 20 };
    return line(r, ctx, { top: bars, bottom: bars, supportTop: [], spanBottom: [], stirrups: h.map(() => ({ dia: 8, legs: 2, spacing: 0.1 })) }, fmt);
  };
  for (const [h, count, ok] of [[[0.6, 0.6], 2, true], [[0.6, 0.4], 2, false], [[0.15, 0.15], 8, false]] as const) {
    const r = make([...h], count);
    expect(r.verifications.find(v => v.label === 'rcSheets.v.lineFit')!.ok).toBe(ok);
    expect(fabricationReady(bendingSchedule({ line: [r], column: [], slab: [], wall: [] }, { code, slabCover: ctx.cover }))).toBe(ok);
  }
});

it('known wrong result: #2670 bases a lap on the surrounding bars, including another mark in the same layer', () => {
  const cage = { top: { count: 2, dia: 20 }, bottom: { count: 2, dia: 16 }, spanBottom: [], supportTop: [{ count: 4, dia: 20 }, { count: 4, dia: 20 }] };
  const data = rows({ L: 17, w: 6 });
  const code = { ...CIRSOC_LINE, development: () => 15 };
  const narrow = beamLine(data, ctx, cage, fmt, code);
  const bare = beamLine(data, ctx, { ...cage, supportTop: [] }, fmt, code);
  const lap = (line: typeof bare) => line.splices.filter(s => s.mark === line.bars.find(b => b.face === 'top' && b.kind === 'continuous')!.mark);
  expect(lap(bare).length).toBeGreaterThan(0);
  expect(lap(narrow).length).toBeGreaterThan(0);
  expect(lap(narrow)[0]!.length).toBeGreaterThan(lap(bare)[0]!.length);
});

it('known wrong result: #2670 uses the axial force and provided hoops at each cutoff', () => {
  const data = rows({ L: 8, w: 5 });
  for (const s of data[0]!.demand.env!) Object.assign(s, { pos: 10, neg: 10, v: 90, nV: -150 });
  const cage = { top: { count: 2, dia: 16 }, bottom: { count: 2, dia: 16 }, spanBottom: [{ count: 2, dia: 16 }], supportTop: [], stirrups: [{ dia: 8, spacing: 0.15, legs: 2 }] };
  const code = { ...CIRSOC_LINE, shear: (_c: unknown, q: { nc?: number }, st: { spacing: number }) => ({ design: q.nc === -150 || st.spacing > 0.15 ? 100 : 160, nominal: 200 }) };
  const cut = beamLine(data, ctx, cage, fmt, code);
  expect(cut.cutoffs).toHaveLength(0);
  expect(cut.bars.find(b => b.kind === 'span')).toMatchObject({ from: 0, to: 8 });
  for (const s of data[0]!.demand.env!) s.nV = 0;
  expect(beamLine(data, ctx, cage, fmt, code).cutoffs.length).toBeGreaterThan(0);
});

it('known wrong result: #2670 requires seismic lap intervals outside the end zones and close hoops across the entire splice', () => {
  const cage = { top: { count: 2, dia: 16 }, bottom: { count: 2, dia: 16 }, spanBottom: [], supportTop: [], stirrups: [{ dia: 10, legs: 2, spacing: 0.2 }] };
  const c = { ...ctx, seismic: { overstrength: 1.25 } };
  const run = (n: number, L: number, spacing: number) => {
    const data = rows({ spans: n, L, w: 3 });
    return beamLine(data, c, { ...cage, stirrups: data.map(() => ({ ...cage.stirrups[0]!, spacing })) }, fmt);
  };
  const sparse = run(1, 16, 0.2);
  expect(sparse.splices.length).toBeGreaterThan(0);
  expect(sparse.verifications.find(v => v.label === 'rcSheets.v.lineSplices')?.ok).toBe(false);
  const joints = run(8, 2, 0.1);
  expect(joints.verifications.find(v => v.label === 'rcSheets.v.lineSplices')?.ok).toBe(false);
  expect(run(1, 8, 0.1).splices).toHaveLength(0);
});

it('known wrong result: #2670 withholds a continuous line when a span names a missing force set', () => {
  const data = rows();
  const good = beamLine(data, ctx, undefined, fmt);
  expect(good.verifications.find(v => v.label === 'rcSheets.v.lineEnvelope')?.ok).toBe(true);
  data[0]!.demand.missing = ['missing load state'];
  const partial = beamLine(data, ctx, good.adopted, fmt);
  expect(partial.verifications.find(v => v.label === 'rcSheets.v.lineEnvelope')?.ok).toBe(false);
});
