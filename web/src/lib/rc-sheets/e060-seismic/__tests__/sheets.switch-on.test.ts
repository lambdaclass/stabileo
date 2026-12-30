import { describe, expect, it } from 'vitest';
import { nominalAt, uniaxialMoment } from '../../aci318-08/biaxial';
import { E060_SET, aci08Mat } from '../../aci318-08/basis';
import { ds60Rules, e060Rules, nsr10Rules } from '../../aci318-08';
import type { BeamContext, BeamDemand, SectionEnv } from '../../beam-row';
import { columnBars, type ColumnContext, type ColumnDemand } from '../../column-row';
import { stackOver } from '../../column-stack';
import { columnTieLayout } from '../../column-ties';
import { makeFmt } from '../../format';
import { wallDetail } from '../../wall-detail';
import type { WallContext, WallDemand } from '../../wall-row';
import { E060_SYSTEMS, REDUCTION, type E060System } from '../rules';
import { DRIFT, raisedDemand, wallNominal } from '../wall';

const f = makeFmt('.');
const M = { fc: 28, fy: 420 };
type Row = { verifications: Array<{ ok: boolean; label: string; clause?: string; demand?: string; capacity?: string; ratio?: number }>; steps: Array<{ title: string }> };
const failed = (r: Row) => r.verifications.filter((v) => !v.ok).map((v) => v.label);
const line = (r: Row, label: string) => r.verifications.find((v) => v.label === label);
const quake = (e060: E060System) => ({ seismic: { overstrength: 1.4, e060 } });

const L = 5.4;
const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'S', x } }, neg: { value: neg, source: { combo: 'S', x } }, nPos: 0, nNeg: 0 });
const beam = (over: Partial<BeamDemand> = {}): BeamDemand => ({
  key: 'beam:1:0', name: 'V1', length: L, b: 0.3, h: 0.55,
  start: env(0.2, 60, 170), span: env(L / 2, 90, 0), end: env(L - 0.2, 60, 170),
  negAny: { value: 170 }, nNegAny: 0, vu: { value: 120 }, nAtV: 0, tu: { value: 0 }, gravityShear: 70,
  faces: { start: 0.2, end: 0.2, shearAt: 0.49 }, supportHalf: { start: 0.2, end: 0.2 }, ends: { start: { kind: 'column', half: 0.2 }, end: { kind: 'column', half: 0.2 } },
  combos: [{ combo: 'S', seismic: true, mStart: -170, mSpan: 90, mEnd: -170, mPos: 90, mNeg: 170, nStart: 0, nSpan: 0, nEnd: 0, v: 120, nV: 0, t: 0 }],
  env: Array.from({ length: 28 }, (_, i) => { const x = (i / 27) * L, r = Math.abs(2 * x / L - 1); return { x, pos: 90 - 30 * r, neg: Math.max(0, 170 * (2 * r - 1)), v: 40 + 80 * r }; }),
  line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V' }, ...over,
} as BeamDemand);
const beamCtx = (s?: E060System): BeamContext => ({ mat: M, cover: 0.04, stirrupDia: 8, diameters: [12, 16, 20, 25], tieDiameters: [8, 10, 12], minTieSpacing: 0.05, torsion: 'equilibrium', ...(s ? quake(s) : {}) });

describe('E.060 chapter 21 in the beam sheets', () => {
  it.each(E060_SYSTEMS)('%s: the proposal answers every check of its own system', (s) => {
    const r = e060Rules.beamRow(beam(), beamCtx(s), undefined, f);
    expect(failed(r)).toEqual([]);
    const special = s === 'frames' || s === 'dual2';
    expect(line(r, 'rcSheets.v.seisBeamVe')!.clause).toBe(special ? '21.5.4.1' : '21.4.3');
    expect(!!line(r, 'rcSheets.v.seisBeamHalf')).toBe(special);
    expect(!!line(r, 'rcSheets.e060.v.beamThird')).toBe(!special);
    expect(r.steps.some((g) => g.title === 'rcSheets.g.seismic21')).toBe(true);
  });

  it.each(E060_SYSTEMS)('%s: the line laid out from it verifies, with hoops from the face over 2h', (s) => {
    const c = beamCtx(s), r = e060Rules.beamRow(beam(), c, undefined, f), l = e060Rules.beamLine([r], c, undefined, f);
    expect(l.verifications.filter((x) => !x.ok).map((x) => x.label)).toEqual([]);
    const ends = l.zones.filter((z) => z.first !== undefined);
    expect(ends).toHaveLength(2);
    for (const z of ends) expect(z.to - z.from).toBeGreaterThanOrEqual(2 * 0.55 - 1e-9);
    expect(ends[0]!.first).toBeCloseTo(s === 'frames' || s === 'dual2' ? 0.05 : 0.1, 12);
  });

  it('more steel on top raises the shear it is designed for', () => {
    const c = beamCtx('frames'), r = e060Rules.beamRow(beam(), c, undefined, f);
    const more = e060Rules.beamRow(beam(), c, { ...r.adopted, top: r.adopted.top.map((g) => ({ ...g, count: g.count + 2 })) }, f);
    expect(line(more, 'rcSheets.v.seisBeamVe')!.ratio!).toBeGreaterThan(line(r, 'rcSheets.v.seisBeamVe')!.ratio!);
  });

  it('a gravity shear that could not be read fails, it is not taken as zero', () => {
    expect(failed(e060Rules.beamRow(beam({ gravityShear: NaN }), beamCtx('frames'), undefined, f))).toContain('rcSheets.v.seisBeamVe');
  });

  it('without the seismic design, and under the other 318-08 codes, nothing of chapter 21 is read', () => {
    const plain = e060Rules.beamRow(beam(), beamCtx(), undefined, f);
    expect(plain.steps.some((g) => g.title === 'rcSheets.g.seismic21')).toBe(false);
    for (const rules of [nsr10Rules, ds60Rules]) {
      expect(rules.seismic).toBe(false);
      expect(rules.beamRow(beam(), beamCtx('frames'), undefined, f).steps.some((g) => g.title === 'rcSheets.g.seismic21')).toBe(false);
    }
    expect(e060Rules.seismic).toBe(true);
  });
});

const column = (over: Partial<ColumnDemand> = {}): ColumnDemand => ({ key: 'column:1:0', name: 'C1', b: 0.4, h: 0.4, length: 3, lu: 2.45, psiTop: 1, psiBot: 1, cases: [
  { combo: 'G', pu: 1100, mxTop: 30, mxBot: -20, myTop: 20, myBot: -15, vx: 20, vy: 15 },
  { combo: 'S', pu: 700, mxTop: 110, mxBot: -120, myTop: 25, myBot: -20, vx: 90, vy: 20 },
], ...over });
const colCtx = (s?: E060System): ColumnContext => ({ mat: M, cover: 0.04, tieDia: 8, diameters: [12, 16, 20, 25], tieDiameters: [8, 10, 12], minTieSpacing: 0.05, ...(s ? quake(s) : {}) });

describe('the steel of 10.5 all along both faces (21.4.4.1, 21.5.2.1)', () => {
  const light = () => beam({ h: 0.6, start: env(0.2, 5, 20), span: env(L / 2, 15, 5), end: env(L - 0.2, 5, 20), negAny: { value: 20 }, vu: { value: 25 }, gravityShear: 20,
    combos: [{ combo: 'S', seismic: true, mStart: -20, mSpan: 15, mEnd: -20, mPos: 15, mNeg: 20, nStart: 0, nSpan: 0, nEnd: 0, v: 25, nV: 0, t: 0 }],
    env: beam().env!.map((p) => ({ ...p, pos: p.pos / 6, neg: p.neg * 20 / 170, v: 25 })) });
  // 30 × 60, f'c 28, fy 420, d = 600 − 40 − 8 − 8 = 544 mm: 0.22·√28·300·544/420 = 452 mm²; 1.2·Mcr asks 354 mm².
  const AS_MIN = 4.52;
  const bars = (count: number) => ({ bottom: [{ count, dia: 16 }], top: [{ count, dia: 16 }], stirrups: { dia: 10, legs: 2, spacing: 0.1 } });

  it.each(E060_SYSTEMS)('%s: a third more than the analysis is no way out, as it is without the chapter', (s) => {
    const plain = e060Rules.beamRow(light(), beamCtx(), undefined, f), own = e060Rules.beamRow(light(), beamCtx(s), undefined, f);
    expect(plain.req.bottom).toBeLessThan(0.5 * AS_MIN);
    expect(own.req.bottom).toBeCloseTo(AS_MIN, 1);
    expect(own.req.top).toBeCloseTo(AS_MIN, 1);
    expect(failed(own)).toEqual([]);
    expect(line(own, 'rcSheets.e060.v.continuous')!.clause).toBe(s === 'frames' || s === 'dual2' ? '21.5.2.1' : '21.4.4.1');
  });

  it('2 Ø16 (4.02 cm²) adopted fail it and 3 Ø16 (6.03 cm²) pass', () => {
    expect(failed(e060Rules.beamRow(light(), beamCtx('walls'), bars(2), f))).toContain('rcSheets.e060.v.continuous');
    expect(failed(e060Rules.beamRow(light(), beamCtx('walls'), bars(3), f))).not.toContain('rcSheets.e060.v.continuous');
    expect(failed(e060Rules.beamRow(light(), beamCtx(), bars(2), f))).toEqual([]);
  });

  it('the line keeps it in the bars that run from end to end', () => {
    for (const s of E060_SYSTEMS) {
      const r = e060Rules.beamRow(light(), beamCtx(s), undefined, f), l = e060Rules.beamLine([r], beamCtx(s), undefined, f);
      expect(failed(l), s).toEqual([]);
      for (const face of ['top', 'bottom'] as const) {
        const run = l.bars.filter((b) => b.face === face && b.kind === 'continuous').reduce((t, b) => t + b.bars.count * Math.PI * b.bars.dia ** 2 / 400, 0);
        expect(run, `${s} ${face}`).toBeGreaterThanOrEqual(AS_MIN - 0.05);
      }
    }
  });
});

describe('E.060 chapter 21 in the column sheets', () => {
  it('over another, thicker bars that hold its hoops stand on the ones below', () => {
    const at = (b: number, h: number, p: number, e: number) => { const pu = p * 28e3 * b * h, m = Math.min(e * h * pu, 2688 * b * h * h); return column({ b, h, length: 3.3, lu: 2.8, cases: [{ combo: 'S', pu, mxTop: m, mxBot: -m, myTop: 0.4 * m, myBot: -0.4 * m, vx: 2 * m / 2.8, vy: 0.8 * m / 2.8 }] }); };
    const c = { ...colCtx('frames'), minTieSpacing: 0.1 };
    for (const [b, h, ...low] of [[0.3, 0.5, 0.35, 0.3], [0.5, 0.5, 0.35, 0.3], [0.6, 0.6, 0.35, 0.3]] as const) {
      const under = e060Rules.columnRow(at(b, h, low[0], low[1]), c, undefined, f), d = at(b, h, 0.05, 0.02);
      const over = e060Rules.columnRow(d, c, undefined, f, stackOver(under, d));
      expect(failed(over), `${b}×${h}`).toEqual([]);
      expect([over.adopted.nx, over.adopted.ny], `${b}×${h}`).toEqual([under.adopted.nx, under.adopted.ny]);
      expect(over.adopted.corner).toBeLessThanOrEqual(under.adopted.corner);
    }
  });

  it.each(E060_SYSTEMS)('%s: the proposal answers every check, and its hoops hold Lo, the middle and the lap', (s) => {
    const r = e060Rules.columnRow(column(), colCtx(s), undefined, f);
    expect(failed(r)).toEqual([]);
    const special = s === 'frames' || s === 'dual2';
    expect(r.confinement!.lo).toBeCloseTo(0.5, 12);
    expect(!!r.confinement!.lapAtFloor).toBe(!special);
    const ties = columnTieLayout(r, 'e060-2009');
    const ends = ties.zones.filter((z) => z.kind === 'end');
    expect(ends).toHaveLength(2);
    for (const z of ends) { expect(z.to - z.from).toBeGreaterThanOrEqual(0.5 - 1e-9); expect(z.spacing).toBeLessThanOrEqual(0.1 + 1e-9); }
    expect(ends[0]!.clause).toBe(special ? '21.6.4.2' : '21.4.5.3');
    for (const z of ties.zones) { expect(z.clause ?? '').not.toMatch(/§18/); expect(z.spacing).toBeLessThanOrEqual(r.confinement!.middle! + 1e-9); }
  });

  it('asked for a moment by the strong-column rule, it grows to it', () => {
    const base = e060Rules.columnRow(column(), colCtx('frames'), undefined, f);
    const strong = e060Rules.columnRow(column(), { ...colCtx('frames'), minMn: 330 }, undefined, f);
    expect(failed(strong)).toEqual([]);
    const steel = (r: typeof base) => columnBars(column(), r.adopted, colCtx('frames')).reduce((sum, b) => sum + b.area, 0);
    expect(steel(strong)).toBeGreaterThan(steel(base));
  });

  it('a side under 25 cm fails in frames and passes 21.4', () => {
    const thin = column({ b: 0.2, cases: [{ combo: 'S', pu: 300, mxTop: 20, mxBot: -20, myTop: 5, myBot: -5, vx: 15, vy: 4 }] });
    expect(failed(e060Rules.columnRow(thin, colCtx('frames'), undefined, f))).toContain('rcSheets.v.seisColDim');
    expect(line(e060Rules.columnRow(thin, colCtx('walls'), undefined, f), 'rcSheets.v.seisColDim')).toBeUndefined();
  });

  it('what the engineer adopts is checked as it is', () => {
    const r = e060Rules.columnRow(column(), colCtx('frames'), undefined, f);
    const loose = e060Rules.columnRow(column(), colCtx('frames'), { ...r.adopted, tieSpacing: 0.2 }, f);
    expect(failed(loose)).toContain('rcSheets.v.seisColSo');
    expect(loose.adopted.tieSpacing).toBe(0.2);
  });
});

const wall = (over: Partial<WallDemand> = {}): WallDemand => ({ key: 'wall:1', name: 'P1', length: 4, height: 3, thickness: 0.25, combos: [
  { combo: 'G', pu: 2600, mu: 200, vu: 40, muV: 3, muH: 2 },
  { combo: 'S', seismic: true, pu: 1500, mu: 4200, vu: 600, muV: 3, muH: 2 },
], ...over });
const base = { storey: 0, above: 0, plastic: 4 };
const wallCtx = (s?: E060System, over: Partial<WallContext> = {}): WallContext => ({ mat: M, cover: 0.025, barDia: 10, diameters: [12, 16, 20, 25], tieDiameters: [8, 10, 12], minTieSpacing: 0.05, wallHeight: 18, place: base, ...(s ? quake(s) : {}), ...over } as WallContext);

describe('E.060 21.9 in the wall sheets', () => {
  it.each(E060_SYSTEMS)('%s: the proposal answers every check with the shear its own bars raise', (s) => {
    const c = wallCtx(s), r = e060Rules.wallRow(wall(), c, undefined, f);
    expect(failed(r)).toEqual([]);
    expect(r.adopted.curtains).toBe(2);
    const t = aci08Mat(M, E060_SET), up = raisedDemand(wall(), c, t, r.adopted, s, base);
    const mn = wallNominal(wall(), c, t, r.adopted, 1500)!.m;
    expect(up.combos[1]!.vu).toBeCloseTo(600 * Math.min(REDUCTION[s], Math.max(1, mn / 4200)), 6);
    expect(up.combos[1]!.vu).toBeGreaterThan(600);
    expect(up.combos[0]!.vu).toBe(40);
  });

  it('boundary elements where c passes ℓm/(600·0.007), carried up the storeys that yield', () => {
    const heavy = wall({ combos: [{ combo: 'S', seismic: true, pu: 5200, mu: 6500, vu: 500, muV: 3, muH: 2 }] });
    const r = e060Rules.wallRow(heavy, wallCtx('walls'), undefined, f), seis = r.seismic!;
    expect(seis.c).toBeGreaterThan(4 / (600 * DRIFT));
    expect(seis.special).toBe(true);
    expect(seis.boundaryLength).toBeCloseTo(Math.max(seis.c - 0.4, seis.c / 2), 9);
    expect(seis.hoops!.spacing).toBeLessThanOrEqual(0.25 + 1e-9);
    const low = wall({ combos: [{ combo: 'S', seismic: true, pu: 900, mu: 1500, vu: 300, muV: 3, muH: 2 }] });
    expect(e060Rules.wallRow(low, wallCtx('walls'), undefined, f).seismic!.special).toBe(false);
    const light = e060Rules.wallRow(low, wallCtx('walls', { belowSpecial: true, place: { storey: 1, above: 3, plastic: 4 } }), undefined, f);
    expect(light.seismic!.special).toBe(true);
    expect(e060Rules.wallRow(low, wallCtx('walls', { belowSpecial: true, place: { storey: 3, above: 9, plastic: 4 } }), undefined, f).seismic!.special).toBe(false);
  });

  it('its drawing says which edges it has by the clauses of 21.9.7, none of ACI 318-19', () => {
    const seen = new Set<string>();
    for (const s of E060_SYSTEMS) for (const k of [0.1, 0.5, 1, 2, 3]) {
      const d = wall({ combos: wall().combos.map((x) => ({ ...x, pu: x.pu * k, mu: x.mu * k })) }), r = e060Rules.wallRow(d, wallCtx(s, { place: base }), undefined, f);
      if (r.status === 'fail') continue;
      const notes = wallDetail(r, 'e060-2009').notes, edge = notes.filter((n) => /special|edgeTies|noBoundary/.test(n.key));
      expect(notes.some((n) => (n.clause ?? '').includes('§18')), `${s} ${k}`).toBe(false);
      for (const n of edge) { expect(n.key).toMatch(/21$/); expect(n.clause).toMatch(/^21\.9\.7/); seen.add(n.key); }
      expect(edge.some((n) => n.key.endsWith('special21')), `${s} ${k}`).toBe(!!r.seismic!.special);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('above where it yields the shear is the analysis\'s', () => {
    const t = aci08Mat(M, E060_SET), a = e060Rules.wallRow(wall(), wallCtx('walls'), undefined, f).adopted;
    expect(raisedDemand(wall(), wallCtx('walls'), t, a, 'walls', { storey: 4, above: 12, plastic: 4 }).combos[1]!.vu).toBe(600);
  });

  it('without the seismic design the wall is the one it was', () => {
    const r = e060Rules.wallRow(wall(), wallCtx(), undefined, f);
    expect(r.seismic).toBeUndefined();
    expect(r.verifications.some((v) => v.label.startsWith('rcSheets.e060.v.wall'))).toBe(false);
  });
});

describe('swept over sizes and demands', () => {
  it.each(E060_SYSTEMS)('%s: beams of 25 × 50 to 40 × 80 all verify', (s) => {
    for (const [b, h] of [[0.25, 0.5], [0.3, 0.6], [0.4, 0.8]] as const) for (const len of [4.5, 7.5]) for (const k of [0.3, 1, 1.5]) for (const half of [0.2, 0.3]) {
      const most = k * 3300 * b * h * h, pos = 0.5 * most, v = 2 * most / len + 40;
      const d = beam({ b, h, length: len, start: env(half, 0.4 * most, most), span: env(len / 2, pos, 0), end: env(len - half, 0.4 * most, most), negAny: { value: most }, vu: { value: v }, gravityShear: 0.5 * v, amplifiedShear: 1.8 * v,
        faces: { start: half, end: half, shearAt: h - 0.06 }, supportHalf: { start: half, end: half }, ends: { start: { kind: 'column', half }, end: { kind: 'column', half } },
        combos: [{ combo: 'S', seismic: true, mStart: -most, mSpan: pos, mEnd: -most, mPos: pos, mNeg: most, nStart: 0, nSpan: 0, nEnd: 0, v, nV: 0, t: 0 }] } as Partial<BeamDemand>);
      expect([b, h, len, k, half, ...failed(e060Rules.beamRow(d, beamCtx(s), undefined, f))]).toEqual([b, h, len, k, half]);
    }
  });

  it.each(E060_SYSTEMS)('%s: columns verify, or fail only on the shear their concrete cannot take', (s) => {
    for (const [b, h] of [[0.3, 0.3], [0.3, 0.5], [0.4, 0.4], [0.6, 0.9]] as const) for (const lu of [2.2, 3.2]) for (const p of [0.05, 0.2, 0.35]) for (const e of [0.05, 0.3]) {
      const pu = p * 28e3 * b * h, mx = Math.min(e * h * pu, 2688 * b * h * h), my = 0.2 * mx;
      const d = column({ b, h, lu, length: lu + 0.5, amplifiedShear: { x: 3 * mx / lu, y: 1.5 * mx / lu }, cases: [{ combo: 'S', pu, mxTop: mx, mxBot: -mx, myTop: my, myBot: -my, vx: 2 * mx / lu, vy: 0.4 * mx / lu }] });
      const r = e060Rules.columnRow(d, colCtx(s), undefined, f), bad = failed(r);
      if (bad.length) { expect(bad).toEqual(['rcSheets.v.seisColVe']); expect(r.adopted.tieDia).toBe(12); expect(r.adopted.tieSpacing).toBeCloseTo(0.05, 9); }
    }
  });

  it.each(E060_SYSTEMS)('%s: walls twice as high as long or more all verify', (s) => {
    for (const length of [1.5, 3, 5]) for (const thickness of [0.15, 0.2, 0.3]) for (const p of [0.03, 0.2]) for (const m of [0.3, 1, 1.8]) for (const wallHeight of [10, 24]) {
      const pu = p * 28e3 * length * thickness, mu = m * 1000 * thickness * length ** 2;
      const d = wall({ length, thickness, combos: [{ combo: 'S', seismic: true, pu, mu, vu: mu / (0.7 * wallHeight), muV: 1, muH: 1 }] });
      expect([length, thickness, p, m, wallHeight, ...failed(e060Rules.wallRow(d, wallCtx(s, { wallHeight, place: { storey: 0, above: 0, plastic: length } }), undefined, f))]).toEqual([length, thickness, p, m, wallHeight]);
    }
  });
});

describe('Mn of a section, by hand', () => {
  const t = aci08Mat({ fc: 28, fy: 420 }, E060_SET), as = 10e-4;
  const s = { b: 0.5, h: 0.3, bars: [{ x: -0.2, y: 0, area: as }, { x: 0.2, y: 0, area: as }] };
  it('two rows of steel: C + Cs = T + P about the centroid', () => {
    const got = nominalAt(s, t, 0, 400)!;
    const a = t.beta1 * got.c, cc = 0.85 * 28 * a * 0.3 * 1000;
    const strain = (depth: number) => 0.003 * (got.c - depth) / got.c, stress = (e: number) => Math.max(-420, Math.min(420, 200000 * e));
    const top = as * 1000 * (stress(strain(0.05)) - (0.05 < a ? 0.85 * 28 : 0)), low = as * 1000 * stress(strain(0.45));
    expect(cc + top + low).toBeCloseTo(400, 3);
    expect(Math.abs(got.my)).toBeCloseTo(cc * (0.25 - a / 2) + top * 0.2 - low * 0.2, 3);
    expect(uniaxialMoment(s, t, 0, 400)).toBeLessThan(Math.abs(got.my));
  });
  it('is none past the section\'s own forces', () => {
    expect(nominalAt(s, t, 0, 1e5)).toBeNull();
    expect(nominalAt(s, t, 0, -1e5)).toBeNull();
  });
});
