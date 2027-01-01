/**
 * The bars that join a column storey to what is below it: the lap is designed (§25.5.5.1 in
 * compression, a third longer under 21 MPa; a class B tension lap where a bar is in tension,
 * never shorter than the compression one; tension under chapter 18), the bottom storey laps with
 * its footing's dowels as any storey with the one below, and the bars from below and the dowels
 * are cranked in at 1:6 by one bar's diameter so they lap beside the bars above, which stand
 * straight at the faces.
 */
import { describe, it, expect } from 'vitest';
import { ACI_COLUMN, CIRSOC_COLUMN, columnRow, columnSplice, tensionLap, type ColumnDemand, type ColumnRow } from '../column-row';
import { CRANK_SLOPE, inwardOf, lapOffset, stackOver } from '../column-stack';
import { columnBarPieces, columnStorey, lapStart, storeyBars, storeyRun } from '../column-run';
import { compressionLapMm } from '../../codes/cirsoc201/anchorage';
import { footingDemands, type FootingDemandInput } from '../footing-demands';
import { footingDetail } from '../footing-detail';
import { scheduleElements } from '../schedule/pieces';
import { ACI_FOOTING_ANCHORAGE, CIRSOC_FOOTING_ANCHORAGE, rulesFor } from '../codes';
import { makeFmt } from '../format';
import { developedLength } from '../shape';
import type { FootingContext } from '../footing-types';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, tieDia: 8, diameters: [12, 16, 20, 25] };
const R = rulesFor('cirsoc201-2025').bends;
const storey = (k: number, b: number, pu: number, m: number): ColumnDemand => ({
  key: `column:1:${k}`, name: 'C1', level: `N${k}`, b, h: b, length: 3, lu: 2.5, psiTop: 1, psiBot: 1,
  cases: [{ combo: 'U', pu, puMin: pu * 0.95, mxTop: m, mxBot: -m, myTop: m / 4, myBot: -m / 4, vx: 10, vy: 5 }],
  joints: { bottom: k === 0 ? 0 : 0.5, top: 0.5 },
});

describe('the lap of a column\'s bars', () => {
  it('in compression is each code\'s §25.5.5.1, a third longer under the f\'c the clause covers', () => {
    // CIRSOC 201-2025 §25.5.5.1: 0,07·fy·db for f'c ≥ 20 MPa; under it ACI 318-19 §25.5.5.2's third, by lineage.
    expect(compressionLapMm(420, 16)).toBeCloseTo(0.07 * 420 * 16, 9);
    expect(compressionLapMm(420, 16, 20)).toBeCloseTo(0.07 * 420 * 16, 9);
    expect(compressionLapMm(420, 16, 19)).toBeCloseTo((4 / 3) * 0.07 * 420 * 16, 9);
    // ACI 318M-19 §25.5.5.1: 0.071·fy·db for f'c ≥ 21 MPa, and §25.5.5.2 a third longer under it.
    expect(compressionLapMm(420, 16, 21, 'aci318-19')).toBeCloseTo(0.071 * 420 * 16, 9);
    expect(compressionLapMm(420, 16, 20, 'aci318-19')).toBeCloseTo((4 / 3) * 0.071 * 420 * 16, 9);
    expect(compressionLapMm(420, 8)).toBe(300);
    expect(columnSplice(ctx, 16, false)).toEqual({ length: expect.closeTo(0.4704, 9), tension: false });
    expect(columnSplice({ ...ctx, mat: { fc: 20, fy: 420 } }, 16, false).length).toBeCloseTo(0.4704, 9);
    expect(columnSplice({ ...ctx, mat: { fc: 20, fy: 420 } }, 16, false, undefined, 'aci318-19').length).toBeCloseTo(0.63616, 9);
  });

  it('under ACI 318-19 the footing dowels and the column rows lap by ACI\'s own §25.5.5.1', () => {
    const h20 = { fc: 20, fy: 420 };
    expect(ACI_FOOTING_ANCHORAGE.lap(h20, 16, false)).toBeCloseTo(0.63616, 9);
    expect(CIRSOC_FOOTING_ANCHORAGE.lap(h20, 16, false)).toBeCloseTo(0.4704, 9);
    expect(ACI_COLUMN.lap).toBe('aci318-19');
    expect(CIRSOC_COLUMN.lap).toBeUndefined();
  });

  it('in tension is a class B lap, never shorter than the compression lap the other combinations ask', () => {
    const t = columnSplice(ctx, 16, true), c = columnSplice(ctx, 16, false);
    expect(t.tension).toBe(true);
    expect(t.length).toBeCloseTo(Math.max(tensionLap(ctx.mat, 16), c.length), 9);
    expect(columnSplice(ctx, 25, true).length).toBeCloseTo(tensionLap(ctx.mat, 25), 9);
    expect(columnSplice(ctx, 25, true).length).toBeGreaterThan(columnSplice(ctx, 25, false).length);
  });

  it('is designed from what the storey\'s bars take: compression where every bar stays compressed, tension where one pulls, and tension under chapter 18', () => {
    const own = { corner: 16, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 8, tieSpacing: 0.15 };
    const squeezed = columnRow(storey(1, 0.4, 1500, 5), ctx, own, f, { fromBelow: true });
    const bent = columnRow(storey(1, 0.4, 100, 120), ctx, own, f, { fromBelow: true });
    expect(squeezed.lap).toEqual({ length: expect.closeTo(columnSplice(ctx, 16, false).length, 9), tension: false });
    expect(bent.lap!.tension).toBe(true);
    expect(bent.verifications.find((v) => v.label === 'rcSheets.v.colSpliceT')!.clause).toBe('§25.5.2');
    const seismic = columnRow(storey(1, 0.4, 1500, 5), { ...ctx, seismic: { overstrength: 1 } } as never, own, f, { fromBelow: true });
    expect(seismic.lap!.tension).toBe(true);
  });

  it('of the bottom storey on a footing is its lap with the dowels, checked as any storey\'s', () => {
    const own = { corner: 16, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 8, tieSpacing: 0.15 };
    const bottom = columnRow(storey(0, 0.4, 1500, 5), ctx, own, f, { fromBelow: true, onFooting: true });
    expect(bottom.onFooting).toBe(true);
    expect(bottom.lap!.length).toBeCloseTo(columnSplice(ctx, 16, false).length, 9);
    expect(bottom.verifications.map((v) => v.label)).toContain('rcSheets.v.colSpliceC');
    expect(columnRow(storey(0, 0.4, 1500, 5), ctx, own, f).lap).toBeUndefined();
  });
});

describe('the crank of the bars from below', () => {
  const own = { corner: 20, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 8, tieSpacing: 0.15 };
  const low = columnRow(storey(0, 0.4, 1500, 5), ctx, own, f, { fromBelow: true, onFooting: true });
  const high = (b: number): ColumnRow => columnRow(storey(1, b, 1000, 5), ctx, own, f, { fromBelow: true, offset: (0.4 - b) / 2, belowDia: 20 });

  it('turns a corner along its diagonal, a face bar square to its face, by the larger bar\'s diameter', () => {
    expect(lapOffset(16, 20)).toBe(0.02);
    expect(inwardOf({ x: 0.15, y: -0.15, row: 'corner' }, { b: 0.4, h: 0.4 })).toEqual([expect.closeTo(-Math.SQRT1_2, 9), expect.closeTo(Math.SQRT1_2, 9)]);
    expect(inwardOf({ x: 0, y: 0.15, row: 'b' }, { b: 0.4, h: 0.4 })).toEqual([0, -1]);
    expect(inwardOf({ x: -0.15, y: 0.02, row: 'h' }, { b: 0.4, h: 0.4 })).toEqual([1, 0]);
  });

  it('runs a storey of the same section from its lap start up through the joint, cranked in at 1:6 to end where the lap above starts, then that lap on', () => {
    const up = high(0.4), rows = [low, up], s = columnStorey(rows, low);
    expect(s).toMatchObject({ cranked: true, hooked: false, dowels: false });
    const run = storeyRun(low, s, 'cirsoc201-2025');
    expect(run.from).toBe(0);
    expect(run.crankAt).toBeCloseTo(3 + 0.25, 9);
    expect(run.top).toBeCloseTo(3 + 0.25 + up.lap!.length, 9);
    const bars = storeyBars(low, s);
    for (const { bar, e, toward } of bars) {
      expect(e).toBeCloseTo(lapOffset(bar.dia, bar.dia), 3);
      const n = inwardOf(bar, low);
      expect(toward[0] * n[0] + toward[1] * n[1]).toBeCloseTo(1, 6);
      const [pc] = columnBarPieces(run, bar.dia, e, R);
      expect(pc!.kind).toBe('cranked');
      const [a, b, c, d] = pc!.shape.pts;
      expect(a).toEqual([0, 0]);
      expect((c![0] - b![0]) * CRANK_SLOPE).toBeCloseTo(c![1] - b![1], 9);
      expect(c![0]).toBeCloseTo(run.crankAt! - run.from, 9);
      expect(d![0] - c![0]).toBeCloseTo(up.lap!.length, 9);
    }
  });

  it('takes the step of the faces as well, ending at the joint\'s face; from 75 mm on the bars hook and dowels lap in', () => {
    const up = high(0.35), s = columnStorey([low, up], low);
    const corner = storeyBars(low, s).find((x) => x.bar.row === 'corner')!;
    expect(corner.e).toBeCloseTo(Math.hypot(0.025, 0.025) + 0.02, 3);
    expect(storeyRun(low, s, 'cirsoc201-2025').crankAt).toBeCloseTo(3 + 0.25, 9);
    const far = high(0.25), t = columnStorey([low, far], low);
    expect(t).toMatchObject({ cranked: false, hooked: true });
    expect(columnStorey([low, far], far).dowels).toBe(true);
  });

  it('starts the bottom storey\'s bars at the footing\'s top, where the dowels\' lap starts, under chapter 18 at the middle half', () => {
    expect(lapStart(low, 'cirsoc201-2025')).toBe(0);
    const confined = { ...low, confinement: { lo: 0.5, so: 0.1 } };
    expect(lapStart(confined, 'aci318-19')).toBeCloseTo(2.5 / 2 - low.lap!.length / 2, 9);
  });
});

describe('a footing\'s dowels', () => {
  const reaction = (nodeId: number, fz: number) => ({ nodeId, fx: 0, fy: 0, fz, mx: 0, my: 0, mz: 0 });
  const input: FootingDemandInput = {
    supportNodes: [1], nodes: new Map([[1, { x: 0, y: 0, z: 0 }]]), footings: [],
    columnAt: () => ({ b: 0.4, h: 0.4, name: 'C1' }), soilOf: () => ({ name: 'S', allowable: 200 }),
    sets: [{ name: 'U', result: { reactions: [reaction(1, 900)] } }],
    cases: [{ type: 'D', result: { reactions: [reaction(1, 400)] } }, { type: 'L', result: { reactions: [reaction(1, 200)] } }],
  };
  const fctx = (bars: FootingContext['columnBars']): FootingContext => ({ fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16], columnBars: bars });
  const row = (bars: FootingContext['columnBars']) => rulesFor('cirsoc201-2025').footingRow(footingDemands(input)[0]!, fctx(bars), undefined, f);

  it('lap with the column\'s bars over the column\'s own lap, starting where it starts', () => {
    const r = row({ count: 8, dia: 16, tension: false, lap: 0.55, lapFrom: 0.3 });
    expect(r.dowels).toMatchObject({ lap: 0.55, above: 0.3, offset: 0.016 });
    const plain = row({ count: 8, dia: 16, tension: false });
    expect(plain.dowels!.lap).toBeCloseTo(compressionLapMm(420, 16, 25) / 1000, 9);
    expect(row({ count: 8, dia: 16, tension: true }).dowels!.lap).toBeGreaterThanOrEqual(plain.dowels!.lap - 1e-9);
  });

  it('hook at the bottom mat, rise through the footing, crank in one bar\'s diameter at 1:6 to end at its top and stand the lap over it', () => {
    const r = row({ count: 8, dia: 16, tension: false, lap: 0.48, lapFrom: 0 });
    const det = footingDetail(r, R), dw = det.dowels!;
    const [foot, heel, bend, crank, top] = dw.shape.pts;
    expect(foot![0]).toBe(dw.foot);
    expect(heel).toEqual([0, 0]);
    expect(crank![1]).toBeCloseTo(r.h - dw.z, 9);
    expect(-crank![0]).toBeCloseTo(0.016, 9);
    expect((crank![1] - bend![1]) * CRANK_SLOPE).toBeCloseTo(Math.abs(crank![0] - bend![0]), 9);
    expect(top![1] - crank![1]).toBeCloseTo(0.48, 9);
    expect(top![0]).toBe(crank![0]);
    expect(dw.z + top![1]).toBeCloseTo(r.h + 0.48, 9);
    const el = scheduleElements({ line: [], column: [], slab: [], wall: [], footing: [r] }, { code: 'cirsoc201-2025', slabCover: 0.02 });
    const piece = el[0]!.pieces.find((p) => p.kind === 'dowel')!;
    expect(piece.count).toBe(8);
    expect(developedLength(piece.shape)).toBeCloseTo(developedLength(dw.shape), 9);
    expect(developedLength(piece.shape)).toBeGreaterThan(r.h - dw.z + 0.48);
  });
});

describe('known wrong result: #2670 stock laps and separate column dowels', () => {
  const bars = { corner: 16, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 8, tieSpacing: 0.15 };
  it.each(['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000', 'is456-2000', 'nbr6118-2023', 'tcvn5574-2018', 'nsr10-c-2010', 'ds60-2011', 'e060-2009', 'ntc-concreto-2023', 'bnbc2020-concrete', 'sni2847-2019', 'ce2021-concrete', 'ntc2018-concrete'] as const)('%s provides lap steel when a single storey exceeds stock length', code => {
    const rules = rulesFor(code), o = { code, slabCover: 0.025 };
    for (const L of [3, 13]) {
      const d = { ...storey(0, 0.4, 1500, 5), length: L };
      const r = rules.columnRow(d, ctx, bars, f);
      const compared = rules.columnRow(d, ctx, bars, f, { fromBelow: true });
      const run = storeyRun(r, columnStorey([r], r), code);
      const pcs = columnBarPieces(run, 16, 0, rules.bends);
      const lengths = pcs.flatMap(p => Array.from({ length: p.count }, () => Math.max(...p.shape.pts.map(v => v[0]))));
      const n = L === 3 ? 1 : 2;
      expect(lengths).toHaveLength(n);
      const overlap = lengths.reduce((sum, v) => sum + v, 0) - (run.top - run.from);
      const lap = compared.lap!.length;
      // §25.5.5.1 of each code at f'c = 25 MPa, Ø16, ADN 420: 0,07·fy·db under CIRSOC 201-2025, 0.071·fy·db under ACI 318-19.
      if (code === 'cirsoc201-2025') expect(lap).toBeCloseTo(0.4704, 8);
      if (code === 'aci318-19') expect(lap).toBeCloseTo(0.47712, 8);
      expect(overlap).toBeCloseTo((n - 1) * lap, 8);
      const schedule = scheduleElements({ line: [], column: [r], slab: [], wall: [] }, o)[0]!;
      expect(schedule.pieces.filter(p => p.kind === 'column').reduce((sum, p) => sum + p.count, 0)).toBe(8 * n);
    }
  });

  it('anchors the separate dowel below the lower joint and reaches the full upper seismic lap in the schedule and model', async () => {
    const code = 'cirsoc201-2025', o = { code, slabCover: 0.025 } as const;
    const low = columnRow(storey(0, 0.45, 1500, 5), ctx, bars, f);
    const upper = columnRow(storey(1, 0.25, 800, 5), ctx, bars, f, { fromBelow: true, belowDia: 16, offset: 0.1 });
    const r = { ...upper, confinement: { lo: 0.5, so: 0.1 }, lap: { length: 0.6 } };
    const rows = [low, r], lapTop = lapStart(r, code) + 0.6;
    expect(lapStart(r, code)).toBeGreaterThan(0.6);
    const { WORLD } = await import('../rebar-3d-geometry');
    const { columnBars3d } = await import('../rebar-3d-columns');
    const placed = columnBars3d(rows, r, WORLD, o, rulesFor(code).bends).filter(b => b.kind === 'dowel');
    expect(placed).toHaveLength(8);
    for (const bar of placed) {
      expect(bar.segments[0]![0]![2]).toBeLessThanOrEqual(-0.47712);
      expect(bar.segments.at(-1)!.at(-1)![2]).toBeCloseTo(lapTop, 8);
    }
    const pieces = scheduleElements({ line: [], column: rows, slab: [], wall: [] }, o).find(e => e.key === r.key)!.pieces.filter(p => p.kind === 'dowel');
    expect(pieces.reduce((sum, p) => sum + p.count, 0)).toBe(8);
    for (const p of pieces) expect(p.shape.pts.at(-1)![0]).toBeCloseTo(placed[0]!.segments.at(-1)!.at(-1)![2] - placed[0]!.segments[0]![0]![2], 8);
  });
});

describe('known wrong result: #2670 offset column cages', () => {
  const bars = { corner: 20, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 8, tieSpacing: 0.15 };
  const lower = columnRow(storey(0, 0.4, 900, 5), ctx, bars, f);
  it.each([-1, 1])('compares both faces of a fixed-face step of sign %i', sign => {
    for (const mm of [74, 75, 76, 100]) {
      const step = sign * mm / 1000;
      const d = { ...storey(1, 0.4 + step, 900, 5), h: 0.4, shift: [step / 2, 0] as [number, number] };
      const place = stackOver(lower, d);
      const upper = columnRow(d, ctx, bars, f, place);
      expect(place.offset).toBeCloseTo(Math.abs(step), 10);
      expect(upper.verifications.some(v => v.label === (mm >= 75 ? 'rcSheets.v.colOffset' : 'rcSheets.v.colCrank'))).toBe(true);
      expect(columnStorey([lower, upper], lower).hooked).toBe(mm >= 75);
      expect(columnStorey([lower, upper], upper).dowels).toBe(mm >= 75);
    }
  });
  it.each([-1, 1])('finishes each crank beside its upper bar with changed cover and signed width change %i', sign => {
    const upper = columnRow({ ...storey(1, 0.4 + sign * 0.04, 900, 5), h: 0.4, shift: [sign * 0.02, 0] }, { ...ctx, cover: 0.036 }, bars, f, { fromBelow: true });
    const rows = [lower, upper], s = columnStorey(rows, lower), run = storeyRun(lower, s, 'cirsoc201-2025');
    const placed = storeyBars(lower, s);
    expect(placed.map(p => p.bar.dia).sort((a, b) => a - b)).toEqual([16, 16, 16, 16, 20, 20, 20, 20]);
    for (const {bar, e, toward} of placed) {
      const dx = Math.sign(bar.x), dy = Math.sign(bar.y), inward = inwardOf(bar, lower);
      const side = bar.row === 'b' ? upper.b : upper.h;
      const held = (side - 2 * (0.036 + 0.008 + 0.010)) / 2 - 0.016 > 15 * 0.008;
      const inset = bar.row === 'corner' ? (0.032 - 0.020) * (1 - Math.SQRT1_2) / 2 : held ? (0.032 - 0.016) / 2 : 0;
      const edge = 0.036 + 0.008 + bar.dia / 2000 + inset;
      const x = dx * (upper.b / 2 - edge) + sign * 0.02 + inward[0] * bar.dia / 1000;
      const y = dy * (upper.h / 2 - edge) + inward[1] * bar.dia / 1000;
      expect(bar.x + e * toward[0]).toBeCloseTo(x, 10);
      expect(bar.y + e * toward[1]).toBeCloseTo(y, 10);
      const pts = columnBarPieces(run, bar.dia, e, R)[0]!.shape.pts;
      expect(pts[2]![0] - pts[1]![0]).toBeCloseTo(6 * Math.hypot(x - bar.x, y - bar.y), 10);
    }
  });
  it('terminates and dowels cages with different numbers of partners', () => {
    const upper = columnRow(storey(1, 0.4, 900, 5), ctx, { ...bars, nx: 2 }, f, stackOver(lower, lower.demand));
    expect(columnStorey([lower, upper], lower).hooked).toBe(true);
    expect(columnStorey([lower, upper], upper).dowels).toBe(true);
  });
});
