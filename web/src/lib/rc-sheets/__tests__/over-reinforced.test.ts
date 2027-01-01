import { describe, expect, it } from 'vitest';
import { rulesFor } from '../codes';
import type { SheetCode } from '../types';
import type { SlabContext, SlabDemand, SlabFace } from '../slab-row';
import type { BeamContext, BeamDemand } from '../beam-row';
import { is456Mat } from '../is456/basis';
import { IS456_LINE } from '../is456/line';
import { momentWithinLimit, stripAtAxial } from '../is456/section';
import { modelFeatures, type FeatureSnapshot } from '../../provenance/model-features';
import { regulationsForCountry } from '../../codes/country-defaults';

const f = (x: number, n = 2) => x.toFixed(n);
const FACES: SlabFace[] = ['bottomX', 'bottomY', 'topX', 'topY'];
const slab = (m: number, h: number, face: SlabFace = 'bottomX', lx = 4, ly = 8): SlabDemand => ({
  key: 's', name: 'S', lx, ly, h, m: Object.fromEntries(FACES.map((x) => [x, { value: x === face ? m : 0 }])) as SlabDemand['m'], q: { x: { value: 5 }, y: { value: 5 } },
});
const ctx = (fc: number, fy: number): SlabContext => ({ mat: { fc, fy }, cover: 0.02, diameters: [8, 10, 12, 16, 20] }) as SlabContext;

/** The most a singly reinforced metre of slab takes in each code, by its own block, kN·m/m. */
const LIMIT = {
  'is456-2000': (fc: number, fy: number, d: number) => { const k = 0.0035 / (0.0055 + 0.87 * fy / 200000); return 0.36 * fc * 1000 * k * (1 - 0.42 * k) * d * d; },
  'nbr6118-2023': (fc: number, _fy: number, d: number) => 0.85 * (fc / 1.4) * 1000 * 0.8 * 0.45 * (1 - 0.4 * 0.45) * d * d,
  'ts500-2000': (fc: number, fy: number, d: number) => { const fyd = fy / 1.15, fcd = fc / 1.5, a = 0.85 * 0.85 * d * 600 / (600 + fyd); return 0.85 * fcd * 1000 * a * (d - a / 2); },
} as const;
const CASES = [['is456-2000', 25, 415], ['is456-2000', 30, 500], ['nbr6118-2023', 25, 500], ['ts500-2000', 25, 420]] as const;
const LABEL = { 'is456-2000': 'rcSheets.is456.v.ductility', 'nbr6118-2023': 'rcSheets.nbr6118.u.ductility', 'ts500-2000': 'rcSheets.ts500.v.rhoBal' } as const;

const strengthOf = (code: SheetCode, d: SlabDemand, fc: number, fy: number, adopted?: Record<SlabFace, { dia: number; spacing: number }>) => {
  const r = rulesFor(code).slabRow(d, ctx(fc, fy), adopted as never, f);
  return { r, bad: r.verifications.filter((v) => !v.ok && !/deflection|wallThickness/i.test(v.label)).map((v) => v.label) };
};

describe('a slab past the most tension steel its code allows does not verify', () => {
  it.each(CASES)('%s, fc %d, fy %d: with the mesh it proposes, nothing above the limiting moment verifies, and the row says why', (code, fc, fy) => {
    let said = 0;
    for (const h of [0.1, 0.12, 0.15, 0.2]) for (const face of FACES) for (let k = 0.7; k < 1.7; k += 0.05) {
      const d0 = h - 0.02 - 0.005, m = k * LIMIT[code](fc, fy, d0);
      const { r, bad } = strengthOf(code, slab(m, h, face, 5, 5), fc, fy);
      const limit = LIMIT[code](fc, fy, r.faces[face].d);
      if (m > limit * 1.001) {
        expect(r.faces[face].ok, `${h} ${face} ${k}`).toBe(false);
        expect(r.status).toBe('fail');
        expect(bad.length, `${h} ${face} ${k}`).toBeGreaterThan(0);
        said += Number(bad.includes(LABEL[code]));
      }
      if (!bad.length) expect(m).toBeLessThanOrEqual(limit * 1.001);
    }
    expect(said).toBeGreaterThan(50);
  });

  it.each(CASES)('%s, fc %d, fy %d: a heavier mesh than the limit fails under a moment it could carry, and a lighter one holds', (code, fc, fy) => {
    const mesh = (spacing: number) => ({ bottomX: { dia: 12, spacing }, bottomY: { dia: 10, spacing: 0.15 }, topX: { dia: 0, spacing: 0 }, topY: { dia: 0, spacing: 0 } });
    const heavy = strengthOf(code, slab(15, 0.12), fc, fy, mesh(0.045));
    expect(heavy.bad).toEqual([LABEL[code]]);
    expect(heavy.r.faces.bottomX.ok).toBe(false);
    const light = strengthOf(code, slab(15, 0.12), fc, fy, mesh(0.15));
    expect(light.bad).toEqual([]);
    expect(light.r.faces.bottomX.ok).toBe(true);
    const idle = strengthOf(code, slab(0, 0.12), fc, fy, mesh(0.045));
    expect(idle.bad).not.toContain(LABEL[code]);
  });
});

describe('a slab proposal past the limit with thick bars tries thinner ones, which leave more depth', () => {
  it.each(CASES)('%s, fc %d, fy %d: a longer list of bars never fails where a shorter one holds', (code, fc, fy) => {
    let rescued = 0;
    for (const h of [0.12, 0.15]) for (let k = 0.7; k < 1.05; k += 0.005) {
      const d = slab(k * LIMIT[code](fc, fy, h - 0.02 - 0.015), h, 'topY', 5, 5);
      const at = (diameters: number[]) => rulesFor(code).slabRow(d, { ...ctx(fc, fy), diameters }, undefined, f);
      const holds = (diameters: number[]) => FACES.every((x) => at(diameters).faces[x].ok);
      const short = holds([8, 10]) || holds([8, 10, 12]), long = holds([8, 10, 12, 16]);
      if (short) expect(long, `${h} ${k}`).toBe(true);
      rescued += Number(short && !holds([16]));
    }
    expect(rescued).toBeGreaterThan(0);
  });
});

it.each(CASES)('%s, fc %d, fy %d: a slab that holds is proposed with the first bar listed, whatever its size', (code, fc, fy) => {
  const d = slab(0.15 * LIMIT[code](fc, fy, 0.165), 0.2, 'topY', 5, 5);
  const first = (diameters: number[]) => rulesFor(code).slabRow(d, { ...ctx(fc, fy), diameters }, undefined, f).adopted.topY.dia;
  expect([first([8, 10, 12, 16]), first([12, 10, 8]), first([10, 8, 12])]).toEqual([expect.any(Number), 12, 10]);
});

describe('IS 456 holds the moment of an over-reinforced section at its limit (Annex G-1.1)', () => {
  const t = is456Mat({ fc: 25, fy: 415 });
  const strip = (as: number, comp = 0) => ({ b: 0.3, h: 0.5, layers: [{ depth: 0.45, area: as * 1e-4 }, { depth: 0.05, area: comp * 1e-4 }] });
  const read = (s: ReturnType<typeof strip>, n = 0) => { const st = stripAtAxial(s, t, n)!; return { st, m: momentWithinLimit(s, t, st) }; };
  const k = 0.0035 / (0.0055 + 0.87 * 415 / 200000);
  const mLim = 0.36 * 25 * 1000 * k * (1 - 0.42 * k) * 0.3 * 0.45 ** 2;

  it('with no compression steel it is Mu,lim of G-1.1(c), whatever the tension steel', () => {
    for (const as of [25, 30, 40]) {
      const { st, m } = read(strip(as));
      expect(st.epsT).toBeLessThan(t.epsLimit);
      expect(m).toBeCloseTo(mLim, 0);
      expect(m).toBeLessThan(st.m);
    }
  });

  it('it never goes down as steel is added, and below the limit it is the moment of equilibrium', () => {
    let last = 0;
    for (let as = 2; as < 45; as += 1) {
      const { st, m } = read(strip(as, 4));
      expect(m).toBeGreaterThanOrEqual(last - 1e-6);
      if (st.epsT >= t.epsLimit) expect(m).toBe(st.m);
      last = m;
    }
  });

  it('compression steel adds its couple to it (G-1.2)', () => {
    const one = read(strip(40)).m, two = read(strip(40, 6)).m;
    const lever = 0.45 - 0.05, sigma = 0.87 * 415 - 0.446 * 25;
    expect(two - one).toBeGreaterThan(0.9 * 6e-4 * sigma * 1000 * lever);
    expect(two - one).toBeLessThan(1.02 * 6e-4 * sigma * 1000 * lever);
  });

  it('a beam with it does not verify under a moment it could carry, and shows no more than the limit', () => {
    const at = (x: number, m: number) => ({ x, pos: { value: m }, neg: { value: 0 }, nPos: 0, nNeg: 0 });
    const beam = (m: number): BeamDemand => ({
      key: 'beam:1:0', name: 'B1', length: 6, b: 0.3, h: 0.5, start: at(0, 0), span: at(3, m), end: at(6, 0),
      negAny: { value: 0 }, nNegAny: 0, vu: { value: 60 }, nAtV: 0, tu: { value: 0 },
      combos: [{ combo: 'U', mStart: 0, mSpan: m, mEnd: 0, mPos: m, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 60, nV: 0, t: 0 }],
      env: Array.from({ length: 17 }, (_, i) => ({ x: i * 6 / 16, pos: m * (1 - (i / 8 - 1) ** 2), neg: 0, v: 60 * Math.abs(1 - i / 8) })),
      line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'B' },
    } as unknown as BeamDemand);
    const c = { mat: { fc: 25, fy: 415 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' } as unknown as BeamContext;
    const rules = rulesFor('is456-2000'), own = rules.beamRow(beam(120), c, undefined, f);
    const heavy = { ...own.adopted, bottom: [{ count: 5, dia: 25 }], top: [{ count: 2, dia: 10 }] };
    const r = rules.beamRow(beam(120), c, heavy as never, f), span = r.flexure.find((x) => x.section === 'span' && x.sign === 'pos')!;
    expect(r.status).toBe('fail');
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toContain('rcSheets.is456.v.ductility');
    const most = 0.36 * 25 * 1000 * k * (1 - 0.42 * k) * 0.3 * span.d ** 2;
    expect(span.phiMn).toBeGreaterThan(most);
    expect(span.phiMn, 'the limit and the couple of 2Ø10').toBeLessThan(most + 1.571e-4 * 0.87 * 415 * 1000 * (span.d - 0.038));
    const line = IS456_LINE.moments(c, [{ demand: beam(120), tension: heavy.bottom, compression: heavy.top, sd: heavy.stirrups.dia, sagging: true } as never]);
    expect(line[0], 'the continuous beam reads the same strength as its span').toBeCloseTo(span.phiMn, 6);
  });
});

describe('who is told', () => {
  const plate = [[1, { id: 1, nodes: [1, 2, 3, 4], materialId: 1, thickness: 0.12 }]];
  const told = (country: string, over: object = {}, quads: unknown = plate) =>
    modelFeatures({ nodes: [], elements: [], materials: [], sections: [], quads, regulations: { version: 1, roles: regulationsForCountry(country) }, ...over } as unknown as FeatureSnapshot).has('slabsWithoutSteelLimit');

  it('a project with slabs in India, Brazil or Turkey, by its loads or by the code of its sheets', () => {
    for (const country of ['IN', 'BR', 'TR']) expect(told(country), country).toBe(true);
    expect(told('AR', { designData: { rcSheets: { code: 'nbr6118-2023' } } })).toBe(true);
  });

  it('not one without slabs, nor one of another country or designed to another code', () => {
    expect(told('IN', {}, [])).toBe(false);
    const group = (kind: string) => ({ groups: [[7, { id: 7, name: 'G', members: { quads: [1] }, data: { kind } }]] });
    expect([told('IN', group('wall')), told('IN', group('slab')), told('IN', group('wall'), [...plate, [2, { id: 2, nodes: [3, 4, 5, 6], materialId: 1, thickness: 0.12 }]])]).toEqual([false, true, true]);
    for (const country of ['AR', 'US', 'DE', 'CO']) expect(told(country), country).toBe(false);
    expect(told('BR', { designData: { rcSheets: { code: 'aci318-19' } } })).toBe(false);
  });
});
