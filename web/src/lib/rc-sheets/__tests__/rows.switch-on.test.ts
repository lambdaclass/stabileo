import { describe, it, expect } from 'vitest';
import { checkSheetFlexure } from '../../engine/codes/argentina/cirsoc201';
import { criteriaOf } from '../criteria';
import { beamRow, type BeamComboForces, type BeamDemand, type SectionEnv } from '../beam-row';
import { beamLine } from '../beam-line';
import { columnRow, columnArea, columnSplice, type ColumnDemand } from '../column-row';
import { columnTieLayout } from '../column-ties';
import { slabRow } from '../slab-row';
import { wallRow, type WallDemand } from '../wall-row';
import { makeFmt } from '../format';
import { sideBarsPlaced, torsionOnFace } from '../side-bars';

const f = makeFmt('.');
const env = (x: number, pos: number, neg: number, n = 0, combo = 'U'): SectionEnv => ({ x, pos: { value: pos, source: { combo, x } }, neg: { value: neg, source: { combo, x } }, nPos: n, nNeg: n });
const beamCtx = { mat: { fc: 30, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const v0001: BeamDemand = {
  key: 'beam:1:0', name: 'V0001', length: 9.8, b: 0.3, h: 0.8,
  start: env(0, 0, 309.248, 21.752), span: env(4.9, 216.265, 0, 21.752), end: env(9.8, 0, 100),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: 162.874 }, nAtV: 21.752, tu: { value: 50.707 }, combos: [],
};
const bounding = (d: BeamDemand, combo = 'U'): BeamComboForces => {
  const at = (e: SectionEnv, x: number) => ({ x, m: e.pos.value >= e.neg.value ? e.pos.value : -e.neg.value, n: e.pos.value >= e.neg.value ? e.nPos : e.nNeg, v: d.vu.value, t: d.tu.value, shear: true });
  const stations = [at(d.start, 0), at(d.span, d.length / 2), at(d.end, d.length)];
  return {
    combo, stations, mStart: stations[0]!.m, mSpan: stations[1]!.m, mEnd: stations[2]!.m,
    mPos: Math.max(0, ...stations.map((p) => p.m)), mNeg: Math.max(0, ...stations.map((p) => -p.m)),
    nStart: stations[0]!.n, nSpan: stations[1]!.n, nEnd: stations[2]!.n, v: d.vu.value, nV: d.nAtV, t: d.tu.value,
  };
};
const withBounding = (d: BeamDemand): BeamDemand => ({ ...d, combos: [bounding(d)] });
const ok = (r: { verifications: Array<{ label: string; ok: boolean }> }, label: string) => r.verifications.find((v) => v.label === label)?.ok;

describe('beam row', () => {
  it('reduces the moment to the tension steel and floors it at 1.4/fy·bw·d', () => {
    const r = beamRow(v0001, beamCtx, undefined, f);
    const mus = r.steps[1]!.steps.find((s) => s.label === 'rcSheets.s.mus')!;
    const section = checkSheetFlexure({ ...beamCtx.mat, cover: beamCtx.cover, stirrupDia: beamCtx.stirrupDia, b: v0001.b, h: v0001.h }, 216.265, 21.752);
    const depth = v0001.h - beamCtx.cover - beamCtx.stirrupDia / 1000 - section.barDia / 2000;
    expect(Number(mus.value!.split(' ')[0])).toBeCloseTo(216.265 + 21.752 * (depth - 0.4), 1);
    expect(r.req.bottom - torsionOnFace(r.adopted.torsionLong)).toBeCloseTo((1.4 / 420) * 30 * depth * 100, 1);
    expect(r.req.top).toBeGreaterThan(r.req.bottom);
    expect(r.req.topAt).toBe('start');
  });

  it('takes the torsion threshold with √f\'c in MPa, so 50.7 kN·m on a 30×80 needs torsion steel', () => {
    const r = beamRow(v0001, beamCtx, undefined, f);
    const th = r.steps.find((g) => g.title === 'rcSheets.g.torsion')!.steps[0]!;
    const expected = 0.75 * 0.33 / 4 * Math.sqrt(30) * 1000 * (0.24 ** 2) / 2.2;
    expect(Number(th.value!.split(' ')[0])).toBeCloseTo(expected, 1);
    expect(expected).toBeLessThan(10);
    expect(r.req.torsionNeglected).toBe(false);
    expect(r.req.al).toBeGreaterThan(0);
  });

  it('reduces compatibility torsion to φ·Tcr', () => {
    const r = beamRow(v0001, { ...beamCtx, torsion: 'compatibility' }, undefined, f);
    expect(r.req.tuDesign).toBeCloseTo(0.75 * 0.33 * Math.sqrt(30) * 1000 * (0.24 ** 2) / 2.2, 1);
  });

  it('designs the bottom steel for a sagging moment at a support, not only at midspan', () => {
    const lateral: BeamDemand = { ...v0001, start: env(0, 280, 309.248, 0, 'W'), tu: { value: 1 } };
    const r = beamRow(lateral, beamCtx, undefined, f);
    expect(r.req.bottomAt).toBe('start');
    expect(r.flexure.find((x) => x.section === 'start' && x.sign === 'pos')!.phiMn).toBeGreaterThanOrEqual(280);
    expect(r.verifications.map((v) => v.label)).toEqual(expect.arrayContaining(['rcSheets.v.flexPos.start', 'rcSheets.v.flexNeg.start', 'rcSheets.v.flexPos.span']));
  });

  it('proposes bars that verify every check, and fails bars a person adopts short', () => {
    const d = withBounding(v0001);
    const good = beamRow(d, beamCtx, undefined, f);
    expect(good.status).not.toBe('fail');
    expect(good.verifications.every((v) => v.ok)).toBe(true);
    const short = beamRow(d, beamCtx, { ...good.proposed, top: [{ count: 2, dia: 16 }] }, f);
    expect(ok(short, 'rcSheets.v.flexNeg.start')).toBe(false);
    expect(short.status).toBe('fail');
  });

  it('asks the minimum steel or a third more than the moment needs, whichever is less (§9.6.1.3), and fails bars under it', () => {
    const light: BeamDemand = { ...v0001, start: env(0, 0, 30), span: env(4.9, 25, 0), end: env(9.8, 0, 30), tu: { value: 1 } };
    const good = beamRow(light, beamCtx, undefined, f);
    const asMin = (1.4 / 420) * 30 * 75.9;
    const g = good.steps.find((s) => s.title === 'rcSheets.g.flexBottom')!.steps;
    const strength = Number(g.find((s) => s.label === 'rcSheets.s.asStrength')!.value!.split(' ')[0]);
    expect(good.req.bottom).toBeCloseTo(Math.max(strength, Math.min(asMin, (4 / 3) * strength)), 1);
    expect(good.req.bottom).toBeLessThan(asMin / 2);
    const enough = beamRow(light, beamCtx, { ...good.proposed, bottom: [{ count: 1, dia: 16 }] }, f);
    expect(ok(enough, 'rcSheets.v.minBottom')).toBe(true);
    const under = beamRow(light, beamCtx, { ...good.proposed, bottom: [{ count: 1, dia: 12 }] }, f);
    expect(under.flexure.find((x) => x.section === 'span' && x.sign === 'pos')!.phiMn).toBeGreaterThan(25);
    expect(ok(under, 'rcSheets.v.minBottom')).toBe(false);
    expect(under.status).toBe('fail');
  });

  it('known wrong result: #2670 a strength-governed support cannot waive the minimum on the opposite face', () => {
    const d: BeamDemand = { ...v0001, start: env(0, 0, 300), span: env(4.9, 25, 0), end: env(9.8, 0, 20), tu: { value: 0 } };
    const proposal = beamRow(d, beamCtx, undefined, f).proposed;
    const cage = { ...proposal, bottom: [{ count: 2, dia: 12 }], top: [{ count: 4, dia: 20 }] };
    const r = beamRow(d, beamCtx, cage, f);
    expect(r.flexure.find(x => x.section === 'start' && x.sign === 'neg')!.phiMn).toBeGreaterThan(300);
    expect(ok(r, 'rcSheets.v.minBottom')).toBe(false);
    expect(r.req.bottom).toBeGreaterThanOrEqual(1.4 / 420 * 30 * 75);
    const surplus = beamRow(d, beamCtx, { ...cage, top: [{ count: 4, dia: 25 }] }, f);
    expect(ok(surplus, 'rcSheets.v.minBottom')).toBe(true);
  });

  it('iterates the proposal until it verifies: a wide beam gets finer bars for crack control', () => {
    const wide = withBounding({ ...v0001, b: 0.8, h: 0.5, start: env(0, 0, 150), span: env(4.9, 180, 0), end: env(9.8, 0, 150), tu: { value: 1 } });
    const r = beamRow(wide, beamCtx, undefined, f);
    expect(ok(r, 'rcSheets.v.crack')).toBe(true);
    expect(r.status).not.toBe('fail');
    const coarse = beamRow(wide, beamCtx, { ...r.proposed, bottom: [{ count: 3, dia: 25 }] }, f);
    expect(ok(coarse, 'rcSheets.v.flexPos.span')).toBe(true);
    expect(ok(coarse, 'rcSheets.v.crack')).toBe(false);
    expect(ok(beamRow(wide, beamCtx, { ...r.proposed, bottom: [{ count: 4, dia: 25 }] }, f), 'rcSheets.v.crack')).toBe(true);
  });

  it('checks the longitudinal torsion bars for spacing and diameter', () => {
    const r = beamRow(v0001, beamCtx, undefined, f);
    expect(ok(r, 'rcSheets.v.alSpacing')).toBe(true);
    const few = beamRow(v0001, beamCtx, { ...r.proposed, torsionLong: { count: 4, dia: 20 } }, f);
    expect(ok(few, 'rcSheets.v.alSpacing')).toBe(false);
  });

  it('puts skin reinforcement on the sides past 90 cm of depth', () => {
    const deep = beamRow({ ...v0001, h: 1.0 }, beamCtx, undefined, f);
    expect(ok(deep, 'rcSheets.v.skin')).toBe(true);
    expect(sideBarsPlaced(deep.adopted).perSide).toBeGreaterThan(0);
    expect(beamRow(v0001, beamCtx, undefined, f).verifications.some((v) => v.label === 'rcSheets.v.skin')).toBe(false);
  });

  it('caps the stirrup spacing at d/2 and 40 cm (Table 9.7.6.2.2)', () => {
    const deep: BeamDemand = { ...v0001, h: 1.2, vu: { value: 60 }, tu: { value: 0.5 } };
    const r = beamRow(deep, beamCtx, undefined, f);
    expect(r.req.sMax).toBeCloseTo(0.4, 6);
    expect(r.adopted.stirrups.spacing).toBeLessThanOrEqual(0.4 + 1e-9);
  });

  it('breaks the adopted bars down by combination', () => {
    const combos = [
      { combo: 'A', mStart: -309, mSpan: 216, mEnd: -100, mPos: 216, mNeg: 309, nStart: 0, nSpan: 0, nEnd: 0, v: 160, nV: 0, t: 50 },
      { combo: 'B', mStart: -10, mSpan: 20, mEnd: -10, mPos: 20, mNeg: 10, nStart: 0, nSpan: 0, nEnd: 0, v: 20, nV: 0, t: 1 },
    ].map((k) => ({ ...k, stations: ([[0, k.mStart], [4.9, k.mSpan], [9.8, k.mEnd]] as const).map(([x, m]) => ({ x, m, n: 0, v: k.v, t: k.t, shear: true })) }));
    const r = beamRow({ ...v0001, combos }, beamCtx, undefined, f);
    expect(r.combos.rows).toHaveLength(2);
    expect(r.combos.rows[0]!.ratio).toBeGreaterThan(r.combos.rows[1]!.ratio);
    expect(r.combos.rows.every((x) => x.ok)).toBe(true);
  });
});

describe('beam line', () => {
  const L = 6;
  const stations = Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L; return { x, pos: 260 * (1 - (2 * x / L - 1) ** 2), neg: 0, v: 420 * Math.abs(1 - 2 * x / L) + 175 }; });
  const combo = { combo: 'U', mStart: 0, mSpan: 260, mEnd: 0, mPos: 260, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 680, nV: 0, t: 0, stations: stations.map((p) => ({ x: p.x, m: p.pos, n: 0, v: p.v, t: 0, shear: true })) };
  const d: BeamDemand = { ...v0001, length: L, h: 0.6, start: env(0, 0, 0), span: env(3, 260, 0), end: env(L, 0, 0), vu: { value: 680 }, tu: { value: 0 }, env: stations, combos: [combo], line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V' } };
  const row = beamRow(d, beamCtx, undefined, f);
  const adopted = { bottom: { count: 3, dia: 20 }, top: { count: 2, dia: 12 }, supportTop: [{ count: 0, dia: 12 }, { count: 0, dia: 12 }], spanBottom: [{ count: 3, dia: 20 }] };

  it('runs a span bar on to the supports where §9.7.3.5 allows no cut-off', () => {
    const open = beamLine([row], beamCtx, { ...adopted, stirrups: [{ dia: 8, legs: 2, spacing: 0.3 }] }, f);
    const bar = open.bars.find((b) => b.kind === 'span')!;
    expect([bar.from, bar.to]).toEqual([0, L]);
    expect(open.cutoffs.filter((x) => x.mark === bar.mark)).toEqual([]);
  });

  it('cuts it where the stirrups give (c), and not where they only carry the shear there', () => {
    const tight = beamLine([row], beamCtx, { ...adopted, stirrups: [{ dia: 8, legs: 2, spacing: 0.045 }] }, f);
    const kept = tight.bars.find((b) => b.kind === 'span')!;
    expect([kept.from, kept.to]).toEqual([0, L]);
    const dense = beamLine([row], beamCtx, { ...adopted, stirrups: [{ dia: 12, legs: 2, spacing: 0.06 }] }, f);
    const bar = dense.bars.find((b) => b.kind === 'span')!;
    expect(bar.from).toBeGreaterThan(0);
    expect(bar.to).toBeLessThan(L);
    expect(dense.cutoffs.filter((x) => x.mark === bar.mark).map((x) => x.legality)).toEqual(['extraStirrups', 'extraStirrups']);
  });
});

describe('seismic provisions', () => {
  it('a beam proposal meets chapter 18: capacity shear, hoops in 2h, the half and quarter rules', () => {
    const combos = [{ combo: 'U2', mStart: -309, mSpan: 216, mEnd: -100, mPos: 216, mNeg: 309, nStart: 0, nSpan: 0, nEnd: 0, v: 160, nV: 0, t: 5 }];
    const r = beamRow({ ...v0001, combos, tu: { value: 5 } }, { ...beamCtx, seismic: { overstrength: 1.25 } }, undefined, f);
    const labels = r.verifications.map((v) => v.label);
    expect(labels).toEqual(expect.arrayContaining(['rcSheets.v.seisBeamVe', 'rcSheets.v.seisBeamHoops', 'rcSheets.v.seisBeamHalf', 'rcSheets.v.seisBeamQuarter']));
    expect(r.verifications.filter((v) => v.label.startsWith('rcSheets.v.seis')).every((v) => v.ok)).toBe(true);
    expect(r.adopted.stirrups.spacing).toBeLessThanOrEqual(Math.min(0.759 / 4, 0.15) + 1e-9);
  });

  it('takes the gravity shear from the combinations without an earthquake case, whatever their names', () => {
    const base = { mStart: -309, mSpan: 216, mEnd: -100, mPos: 216, mNeg: 309, nStart: 0, nSpan: 0, nEnd: 0, nV: 0, t: 5 };
    const combos = [{ ...base, combo: 'ELU 1', v: 100 }, { ...base, combo: 'U2', seismic: true, v: 160 }];
    const r = beamRow({ ...v0001, combos, tu: { value: 5 } }, { ...beamCtx, seismic: { overstrength: 1.25 } }, undefined, f);
    const ve = r.steps.find((g) => g.title === 'rcSheets.g.seismic')!.steps.find((s) => s.label === 'rcSheets.s.seisVe')!;
    expect(ve.value).toContain(`+ ${f(100)} =`);
  });

  it('a column takes a second row inside its faces: counted in the area and the capacity, drawn, and checked for spacing', async () => {
    const { columnBars, columnArea, columnLabel } = await import('../column-row');
    const { columnSection } = await import('../drawing');
    const { columnLayout } = await import('../column-layout');
    const col: ColumnDemand = { key: 'column:9:0', name: 'C9', b: 0.3, h: 0.3, length: 3, lu: 2.7, psiTop: 1, psiBot: 1, cases: [{ combo: 'U', pu: 1100, mxTop: 80, mxBot: -64, myTop: 30, myBot: -18, vx: 30, vy: 30 }] };
    const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [16] };
    const one = { corner: 16, nx: 2, dx: 16, ny: 2, dy: 16, tieDia: 8, tieSpacing: 0.15 };
    const two = { ...one, inner: { nx: 2, ny: 0, dia: 16 } };
    expect(columnBars(col, two, ctx as never)).toHaveLength(columnBars(col, one, ctx as never).length + 4);
    expect(columnArea(two) - columnArea(one)).toBeCloseTo(4 * columnArea({ ...one, nx: 0, ny: 0 }) / 4, 6);
    expect(columnLabel(two)).toContain('(b, 2)');
    expect(columnSection(col.b, col.h, 0.03, two).bars).toHaveLength(16);
    const inner = columnBars(col, two, ctx as never).slice(12);
    const outerY = Math.max(...columnLayout(col, one, ctx.cover).bars.filter((b) => b.row === 'b').map((b) => b.y));
    expect(Math.max(...inner.map((b) => b.y))).toBeCloseTo(outerY - 0.016 - 0.04, 9);
    const r1 = columnRow(col, ctx, one, f), r2 = columnRow(col, ctx, two, f);
    expect(r2.checks.ratio).toBeLessThan(r1.checks.ratio);
    expect(ok(r2, 'rcSheets.v.colSpacing')).toBe(true);
    // Rows inside both pairs of faces of a 30 × 30 meet at the inner corners: 40 mm clear is not there.
    expect(ok(columnRow(col, ctx, { ...one, inner: { nx: 2, ny: 2, dia: 16 } }, f), 'rcSheets.v.colSpacing')).toBe(false);
    const p = columnRow(col, { ...ctx, diameters: [16, 20, 25] }, undefined, f);
    expect(p.status).not.toBe('fail');
  });

  it('a column whose steel fits no layout of the allowed bars says so, with the most that fits, rather than a layout that does not fit', () => {
    const col: ColumnDemand = { key: 'column:9:0', name: 'C9', b: 0.3, h: 0.3, length: 3, lu: 2.7, psiTop: 1, psiBot: 1, cases: [{ combo: 'U', pu: 1100, mxTop: 80, mxBot: -64, myTop: 30, myBot: -18, vx: 30, vy: 30 }] };
    const p = columnRow(col, { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [16] }, undefined, f);
    expect(p.status).toBe('fail');
    expect(ok(p, 'rcSheets.v.colNoLayout')).toBe(false);
    expect(ok(p, 'rcSheets.v.colSpacing')).toBe(true);
    expect(p.checks.area).toBeGreaterThan(30);
  });

  it('a column proposal takes the smallest diameter with bars on every face before a larger one, and rows inside only after', () => {
    const col: ColumnDemand = { key: 'column:1:0', name: 'C1', b: 0.4, h: 0.4, length: 3, lu: 2.7, psiTop: 1.5, psiBot: 1.5, cases: [{ combo: 'U', pu: 2500, mxTop: 120, mxBot: -60, myTop: 40, myBot: -20, vx: 20, vy: 8 }] };
    const r = columnRow(col, { mat: { fc: 25, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [12, 16, 20, 25, 32] }, undefined, f);
    expect(r.status).not.toBe('fail');
    expect(r.proposed.corner).toBe(20);
    expect(r.proposed.nx).toBeGreaterThanOrEqual(1);
    expect(r.proposed.ny).toBe(r.proposed.nx);
    expect(r.proposed.inner).toBeUndefined();
  });

  it('a column takes a third row when the second is full, held off it by the clear spacing of §25.2.3, and fails the spacing check when the rows meet', async () => {
    const { columnBars, columnArea, columnLabel, innerCrossties } = await import('../column-row');
    const col: ColumnDemand = { key: 'column:9:0', name: 'C9', b: 0.6, h: 0.6, length: 3, lu: 2.7, psiTop: 1, psiBot: 1, cases: [{ combo: 'U', pu: 1100, mxTop: 80, mxBot: -64, myTop: 30, myBot: -18, vx: 30, vy: 30 }] };
    const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [16] };
    const two = { corner: 16, nx: 2, dx: 16, ny: 2, dy: 16, tieDia: 8, tieSpacing: 0.15, inner: { nx: 2, ny: 2, dia: 16 } };
    const three = { ...two, inner: { ...two.inner, rows: 2 } };
    expect(columnBars(col, three, ctx as never)).toHaveLength(columnBars(col, two, ctx as never).length + 8);
    expect(columnArea(three) - columnArea(two)).toBeCloseTo(columnArea(two) - columnArea({ ...two, inner: undefined }), 9);
    expect(columnLabel(three)).toContain('4×2 Ø16 (b, 2–3)');
    expect(innerCrossties(col, three, ctx).x).toBe(4);
    const ys = [...new Set(columnBars(col, three, ctx as never).slice(12).map((b) => +b.y.toFixed(6)))].filter((y) => y > 0).sort((p, q) => q - p);
    expect(ys[0]! - ys[1]!).toBeCloseTo(0.016 + 0.04, 3);
    expect(ok(columnRow(col, ctx, three, f), 'rcSheets.v.colSpacing')).toBe(true);
    const small = { ...col, b: 0.25, h: 0.25 };
    expect(ok(columnRow(small, ctx, three, f), 'rcSheets.v.colSpacing')).toBe(false);
  });

  it('a column proposal meets chapter 18: confinement spacing and Ash', () => {
    const col: ColumnDemand = { key: 'column:1:0', name: 'C1', b: 0.4, h: 0.4, length: 3, lu: 2.7, psiTop: 1.5, psiBot: 0.2, cases: [{ combo: 'U', pu: 1400, mxTop: 80, mxBot: -40, myTop: 25, myBot: -10, vx: 40, vy: 12 }] };
    const r = columnRow(col, { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [12, 16, 20, 25], seismic: { overstrength: 1.25 } }, undefined, f);
    for (const l of ['rcSheets.v.seisColSo', 'rcSheets.v.seisColAsh', 'rcSheets.v.seisColDim', 'rcSheets.v.seisColRho']) expect(ok(r, l)).toBe(true);
    expect(r.confinement!.lo).toBeCloseTo(0.45, 9);
    expect(r.confinement!.so).toBeGreaterThanOrEqual(r.adopted.tieSpacing - 1e-9);
  });

  it('a column on a storey below laps its bars as a tension splice under chapter 18 (§18.7.4.3), in compression without it', () => {
    const col: ColumnDemand = { key: 'column:1:1', name: 'C1', b: 0.4, h: 0.4, length: 3, lu: 2.7, psiTop: 1.5, psiBot: 1.5, cases: [{ combo: 'U', pu: 1400, mxTop: 80, mxBot: -40, myTop: 25, myBot: -10, vx: 40, vy: 12 }] };
    const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [12, 16, 20, 25] };
    const seis = columnRow(col, { ...ctx, seismic: { overstrength: 1.25 } }, undefined, f, { fromBelow: true });
    const plain = columnRow(col, ctx, undefined, f, { fromBelow: true });
    expect(seis.lap!.tension).toBe(true);
    expect(plain.lap!.tension).toBe(false);
    expect(seis.verifications.some((v) => v.label === 'rcSheets.v.colSpliceT')).toBe(true);
    expect(columnRow(col, ctx, undefined, f).lap).toBeUndefined();
  });

  it('laps in the middle half in the seismic system (§18.7.4.3), and from the floor outside it (§18.14), confined either way', () => {
    const col: ColumnDemand = { key: 'column:1:1', name: 'C1', b: 0.4, h: 0.4, length: 3, lu: 2.7, psiTop: 1.5, psiBot: 1.5, cases: [{ combo: 'U', pu: 1400, mxTop: 80, mxBot: -40, myTop: 25, myBot: -10, vx: 40, vy: 12 }] };
    const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [12, 16, 20, 25] };
    const frame = columnRow(col, { ...ctx, seismic: { overstrength: 1.25 } }, undefined, f, { fromBelow: true });
    const gravity = columnRow(col, { ...ctx, seismic: { overstrength: 1.25, gravity: true } }, undefined, f, { fromBelow: true });
    const lapOf = (r: typeof frame) => columnTieLayout(r, 'cirsoc201-2025').zones.find((z) => z.kind === 'lap')!;
    expect(lapOf(frame).from).toBeGreaterThan(0.5);
    expect(lapOf(frame).clause).toBe('§18.7.4.3');
    expect(lapOf(gravity).from).toBe(0);
    expect(lapOf(gravity).clause).toBe('§18.14.3');
    expect(gravity.confinement!.lo).toBeCloseTo(frame.confinement!.lo, 9);
    expect(columnTieLayout(gravity, 'cirsoc201-2025').zones.some((z) => z.kind === 'end' && z.confined)).toBe(true);
  });
});

describe('column row', () => {
  const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [12, 16, 20, 25, 32] };
  const base: ColumnDemand = {
    key: 'column:1:0', name: 'C1', b: 0.3, h: 0.3, length: 3, lu: 2.7, psiTop: 1.5, psiBot: 0.2,
    cases: [{ combo: 'U', pu: 1400, mxTop: 80, mxBot: -40, myTop: 25, myBot: -10, vx: 40, vy: 12 }],
  };

  it('finds the steel ratio on the interaction surface instead of a chart, between 1 % and 8 %', () => {
    const r = columnRow(base, ctx, undefined, f);
    expect(r.req.rho).toBeGreaterThan(0.01);
    expect(r.req.rho).toBeLessThan(0.08);
    expect(r.checks.ratio).toBeLessThanOrEqual(1);
    expect(columnArea(r.proposed)).toBeGreaterThanOrEqual(r.req.ast - 1e-6);
    expect(r.status).not.toBe('fail');
  });

  it('floors a lightly loaded column at 1 %', () => {
    const r = columnRow({ ...base, cases: [{ combo: 'U', pu: 100, mxTop: 2, mxBot: -1, myTop: 0, myBot: 0 }] }, ctx, undefined, f);
    expect(r.req.rho).toBeCloseTo(0.01, 6);
  });

  it('fails an adopted layout under the demand', () => {
    const thin = columnRow(base, ctx, { corner: 12, nx: 0, dx: 12, ny: 0, dy: 12, tieDia: 6, tieSpacing: 0.15 }, f);
    expect(thin.checks.ratio).toBeGreaterThan(1);
    expect(thin.status).toBe('fail');
  });

  it('magnifies the moment of a slender column, in single curvature more than in double', () => {
    const slender = { ...base, lu: 6, length: 6.3, psiTop: 5, psiBot: 5 };
    const single = columnRow({ ...slender, cases: [{ combo: 'U', pu: 600, mxTop: 40, mxBot: 40, myTop: 0, myBot: 0 }] }, ctx, undefined, f);
    const double = columnRow({ ...slender, cases: [{ combo: 'U', pu: 600, mxTop: 40, mxBot: -40, myTop: 0, myBot: 0 }] }, ctx, undefined, f);
    expect(single.req.ast).toBeGreaterThan(double.req.ast);
  });

  it('checks shear, and tightens the ties of the proposal for it', () => {
    const sheared = { ...base, cases: [{ ...base.cases[0]!, vx: 260 }] };
    const r = columnRow(sheared, ctx, undefined, f);
    expect(r.checks.shearX).toBeLessThanOrEqual(1);
    const open = columnRow(sheared, ctx, { ...r.proposed, tieDia: 6, tieSpacing: 0.25 }, f);
    expect(open.checks.shearX).toBeGreaterThan(1);
    expect(open.status).toBe('fail');
  });

  it('keeps the bar pattern of the storey below and only steps the diameter down', () => {
    const below = columnRow(base, ctx, undefined, f);
    const light = { ...base, cases: [{ combo: 'U', pu: 500, mxTop: 20, mxBot: -10, myTop: 5, myBot: -2, vx: 10, vy: 5 }] };
    const above = columnRow(light, ctx, undefined, f, { pattern: { nx: below.adopted.nx, ny: below.adopted.ny, maxDia: below.adopted.corner }, fromBelow: true });
    expect([above.adopted.nx, above.adopted.ny]).toEqual([below.adopted.nx, below.adopted.ny]);
    expect(above.adopted.corner).toBeLessThanOrEqual(below.adopted.corner);
    expect(above.verifications.some((v) => v.label === 'rcSheets.v.colSpliceC' || v.label === 'rcSheets.v.colSpliceT')).toBe(true);
  });

  it('laps column bars 0,07·fy·db in compression (CIRSOC 201-2025 §25.5.5.1), and as a class B tension splice otherwise', () => {
    expect(columnSplice(ctx, 16, false).length).toBeCloseTo(0.07 * 420 * 16 / 1000, 6);
    expect(columnSplice(ctx, 16, true).length).toBeGreaterThan(columnSplice(ctx, 16, false).length);
  });

  it('holds every corner and alternate bar, and none more than min(15·dbe; 150 mm) clear from a held one (§25.7.2.3), symmetrically on each face', async () => {
    const { bracedFaceBars } = await import('../column-row');
    const wide = { ...base, b: 0.5, h: 0.5 };
    const layout = { corner: 16, nx: 2, dx: 16, ny: 2, dy: 16, tieSpacing: 0.15 };
    expect(columnRow(wide, ctx, { ...layout, tieDia: 6 }, f).checks.crossties.x).toBe(2);
    expect(columnRow(wide, ctx, { ...layout, tieDia: 10 }, f).checks.crossties.x).toBe(2);
    expect(columnRow(wide, ctx, { ...layout, nx: 3, ny: 3, tieDia: 10 }, f).checks.crossties.x).toBe(1);
    expect(bracedFaceBars(0.5, 3, 16, 16, { cover: 0.03 }, 10)).toEqual([2]);
    expect(bracedFaceBars(0.5, 5, 16, 16, { cover: 0.03 }, 10)).toEqual([2, 4]);
    expect(bracedFaceBars(0.5, 4, 16, 16, { cover: 0.03 }, 10)).toEqual([2, 3]);
  });

  it('refuses the approximate method past k·lu/r = 100', () => {
    const r = columnRow({ ...base, lu: 12, length: 12.3, psiTop: 10, psiBot: 10 }, ctx, undefined, f);
    expect(ok(r, 'rcSheets.v.slenderMax')).toBe(false);
  });
});

describe('slab row', () => {
  const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, diameters: [6, 8, 10, 12, 16] };
  const m = (bx: number, by: number, tx: number, ty: number) => ({ bottomX: { value: bx }, bottomY: { value: by }, topX: { value: tx }, topY: { value: ty } });

  it('designs the support (top) steel for its moment, not for the minimum', () => {
    const r = slabRow({ key: 'slab:1', name: 'L1', lx: 8.45, ly: 5.38, h: 0.15, m: m(5.4, 12.2, 6.9, 34.1) }, ctx, undefined, f);
    expect(r.faces.bottomX.asMin).toBeCloseTo(0.0018 * 100 * 15, 2);
    expect(r.faces.topY.asReq).toBeGreaterThan(2 * r.faces.topY.asMin);
    expect(r.faces.topY.phiMn).toBeGreaterThanOrEqual(34.1);
    expect(r.status).not.toBe('fail');
  });

  it('asks no top steel where no face moment needs it', () => {
    const r = slabRow({ key: 'slab:1', name: 'L1', lx: 4, ly: 4, h: 0.12, m: m(6, 6, 0, 0) }, ctx, undefined, f);
    expect(r.faces.topX.asReq).toBe(0);
    expect(r.proposed.topX.dia).toBe(0);
  });

  it('checks spacing against the two-way limit and fails a mesh too open', () => {
    const r = slabRow({ key: 'slab:1', name: 'L1', lx: 4, ly: 4, h: 0.12, m: m(6, 6, 0, 0) }, ctx, undefined, f);
    const open = slabRow({ key: 'slab:1', name: 'L1', lx: 4, ly: 4, h: 0.12, m: m(6, 6, 0, 0) }, ctx, { ...r.proposed, bottomX: { dia: 12, spacing: 0.35 } }, f);
    expect(r.oneWay).toBe(false);
    expect(open.faces.bottomX.ok).toBe(false);
  });

  it('checks one-way shear per metre against φ·Vc', () => {
    const q = (v: number) => ({ x: { value: v }, y: { value: 10 } });
    const r = slabRow({ key: 'slab:1', name: 'L1', lx: 4, ly: 4, h: 0.12, m: m(6, 6, 0, 0), q: q(30) }, ctx, undefined, f);
    expect(ok(r, 'rcSheets.v.slabShearX')).toBe(true);
    const high = slabRow({ key: 'slab:1', name: 'L1', lx: 4, ly: 4, h: 0.12, m: m(6, 6, 0, 0), q: q(200) }, ctx, undefined, f);
    expect(ok(high, 'rcSheets.v.slabShearX')).toBe(false);
  });
});

describe('wall row', () => {
  const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 12, diameters: [10, 12, 16, 20, 25] };
  const wall: WallDemand = { key: 'wall:1:0', name: 'M1', length: 4, height: 3, thickness: 0.2, combos: [{ combo: 'U', pu: 1200, mu: 5000, vu: 450, muV: 4, muH: 2 }] };

  it('proposes web steel at the minimum ratios and boundary bars for the in-plane moment, and it verifies', () => {
    const r = wallRow(wall, ctx, undefined, f);
    expect(r.status).not.toBe('fail');
    expect(r.adopted.boundary?.count ?? 0).toBeGreaterThan(0);
    expect(ok(r, 'rcSheets.v.wallShear')).toBe(true);
    expect(ok(r, 'rcSheets.v.wallRhoL')).toBe(true);
    expect(r.adopted.curtains).toBe(1);
  });

  it('fails a wall without boundary bars under that moment', () => {
    const r = wallRow(wall, ctx, undefined, f);
    const bare = wallRow(wall, ctx, { ...r.proposed, vertical: { diameter: 12, spacing: 0.225 }, boundary: { count: 0, diameter: 16 } }, f);
    expect(ok(bare, 'rcSheets.v.wallRhoL')).toBe(true);
    expect(ok(bare, 'rcSheets.v.wallPM')).toBe(false);
    expect(bare.status).toBe('fail');
  });

  it('meshes with the thinnest allowed diameter whose bars stand the criterion\'s spacing apart or more, the thickest where none does', () => {
    const inPlane: WallDemand = { ...wall, combos: wall.combos.map((k) => ({ ...k, muV: 0, muH: 0 })) };
    const at = (meshDiameters: number[], wallMeshSpacing?: number) => wallRow(inPlane, { ...ctx, meshDiameters, ...(wallMeshSpacing ? { criteria: { ...criteriaOf(), wallMeshSpacing } } : {}) }, undefined, f).proposed;
    const mesh = at([8, 10, 12, 16]);
    expect(Math.min(mesh.vertical.spacing, mesh.horizontal.spacing)).toBeGreaterThanOrEqual(0.15 - 1e-9);
    const thinner = [8, 10, 12, 16].filter((x) => x < mesh.vertical.diameter);
    for (const dia of thinner) { const m = at([dia]); expect(Math.min(m.vertical.spacing, m.horizontal.spacing)).toBeLessThan(0.15); }
    expect(at([8, 10, 12, 16], 0.3).vertical.diameter).toBe(16);
    expect(at([8]).vertical.diameter).toBe(8);
  });

  it('asks two curtains past 25 cm and horizontal steel for a large in-plane shear', () => {
    const thick = wallRow({ ...wall, thickness: 0.3, combos: [{ ...wall.combos[0]!, vu: 2500 }] }, ctx, undefined, f);
    expect(thick.adopted.curtains).toBe(2);
    expect(thick.req.rhoT).toBeGreaterThan(0.0025);
    expect(ok(thick, 'rcSheets.v.wallShear')).toBe(true);
  });
});
