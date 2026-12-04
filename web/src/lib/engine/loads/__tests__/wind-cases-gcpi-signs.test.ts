import { describe, it, expect } from 'vitest';
import { roofLoads, windLoadCases, WIND_DIRECTIONS, type WindAxis, type WindModel, type WindRoofLoad, type WindCaseLoads } from '../wind-cases';
import { windRoofCarriers } from '../wind-roof-geometry';
import { windHeightField } from '../wind-pressure-field';
import type { WindProject } from '../../../codes/cirsoc102/wind';

function box(bx: number, by: number, h: number): WindModel {
  const nodes = new Map<number, { id: number; x: number; y: number; z?: number }>();
  const pts: Array<[number, number]> = [[0, 0], [bx, 0], [bx, by], [0, by]];
  pts.forEach(([x, y], i) => {
    nodes.set(i + 1, { id: i + 1, x, y, z: 0 });
    nodes.set(i + 5, { id: i + 5, x, y, z: h });
  });
  const elements = new Map<number, { id: number; nodeI: number; nodeJ: number }>();
  let id = 1;
  for (let i = 1; i <= 4; i++) elements.set(id, { id: id++, nodeI: i, nodeJ: i + 4 });
  for (let i = 5; i <= 8; i++) elements.set(id, { id: id++, nodeI: i, nodeJ: i === 8 ? 5 : i + 1 });
  return { nodes, elements };
}

const project = (along: number, across: number, h: number): WindProject => ({
  basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building',
  enclosure: 'enclosed', meanRoofHeight: h, L: along, B: across, roofSlopeDeg: 0, rigid: true,
});

const bx = 30, by = 8, h = 4, tributaryWidth = 2;
const m = box(bx, by, h);
const axes: WindAxis[] = [
  { axis: 'x', across: by, along: bx, pressureField: windHeightField({ model: m, axis: 'x', from: 0, to: h, pressure: () => 40 / (by * h) }), project: project(bx, by, h), qhNm2: 800, gcpi: 0.18 },
  { axis: 'y', across: bx, along: by, pressureField: windHeightField({ model: m, axis: 'y', from: 0, to: h, pressure: () => 60 / (bx * h) }), project: project(by, bx, h), qhNm2: 800, gcpi: 0.18 },
];
const roof = windRoofCarriers(m).members;
const roofIds = new Set(roof.map(r => r.id));
const bounds = { minX: 0, maxX: bx, minY: 0, maxY: by };
const [ax, ay] = axes as [WindAxis, WindAxis];
const run = windLoadCases({ model: m, axes, set: 'all', directions: WIND_DIRECTIONS, tributaryWidth, speed: 45 });

const sign = (s: number) => (s > 0 ? '+' : '−');
const direction = (axis: 'x' | 'y', s: number) => `${sign(s)}${axis.toUpperCase()}`;
const find = (key: string, params: Record<string, string>) => {
  const found = run.cases.filter(c => c.nameKey === key && Object.entries(params).every(([k, v]) => c.nameParams[k] === v));
  expect(found, `${key} ${JSON.stringify(params)}`).toHaveLength(1);
  return found[0]!;
};

type Segment = { elementId: number; facet: number; a: number; b: number; q: number; qX: number; qY: number };
const atMid = (rows: Array<WindRoofLoad | Segment>, elementId: number, facet: number, x: number) =>
  rows.filter(p => p.elementId === elementId && p.facet === facet && p.a <= x && p.b >= x).reduce((s, p) => ({ q: s.q + p.q, qX: s.qX + p.qX, qY: s.qY + p.qY }), { q: 0, qX: 0, qY: 0 });
const magnitude = (v: { q: number; qX: number; qY: number }) => Math.hypot(v.q, v.qX, v.qY);
const roofPart = (c: WindCaseLoads) => c.distributed.filter(p => roofIds.has(p.elementId));
const lateralPart = (c: WindCaseLoads) => c.distributed.filter(p => !roofIds.has(p.elementId));

function expectRoof(actual: WindRoofLoad[], expected: (elementId: number, facet: number, x: number) => { q: number; qX: number; qY: number }) {
  expect(actual.length).toBeGreaterThan(0);
  const keys = new Set(roof.flatMap(r => [0, 1].map(f => `${r.id}:${f}`)));
  for (const key of keys) {
    const [id, facet] = key.split(':').map(Number) as [number, number];
    const cuts = [...new Set(actual.filter(p => p.elementId === id && p.facet === facet).flatMap(p => [p.a, p.b]))].sort((a, b) => a - b);
    for (let k = 1; k < cuts.length; k++) {
      const x = (cuts[k - 1]! + cuts[k]!) / 2;
      const got = atMid(actual, id, facet, x), want = expected(id, facet, x);
      expect(got.q).toBeCloseTo(want.q, 10);
      expect(got.qX).toBeCloseTo(want.qX, 10);
      expect(got.qY).toBeCloseTo(want.qY, 10);
    }
  }
  for (const r of roof) {
    const length = Math.hypot(r.lh, r.dz);
    for (let i = 0; i < 20; i++) {
      const x = length * (i + 0.37) / 20;
      for (const facet of [0, 1]) {
        const want = expected(r.id, facet, x);
        if (magnitude(want) > 0) expect(magnitude(atMid(actual, r.id, facet, x))).toBeCloseTo(magnitude(want), 10);
      }
    }
  }
}

const roofFor = (a: WindAxis, s: 1 | -1, g: 1 | -1) => roofLoads(roof, a, s, g, tributaryWidth, bounds);
const scaledAt = (rows: WindRoofLoad[], k: number) => (id: number, facet: number, x: number) => {
  const v = atMid(rows, id, facet, x);
  return { q: k * v.q, qX: k * v.qX, qY: k * v.qY };
};
const largerAt = (a: WindRoofLoad[], b: WindRoofLoad[], k: number) => (id: number, facet: number, x: number) => {
  const p = atMid(a, id, facet, x), q = atMid(b, id, facet, x);
  const v = magnitude(p) >= magnitude(q) ? p : q;
  return { q: k * v.q, qX: k * v.qX, qY: k * v.qY };
};

describe('wind cases 2 to 4 with both signs of the internal pressure', () => {
  it('the negative internal pressure changes the roof loads of this plan', () => {
    expect(roof.length).toBeGreaterThan(0);
    const plus = roofFor(ax, 1, 1), minus = roofFor(ax, 1, -1);
    expect(plus.some((p, i) => Math.abs(p.q - (minus[i]?.q ?? 0)) > 1e-6)).toBe(true);
  });

  for (const g of [1, -1] as const) {
    it(`case 2 with GCpi ${sign(g)}: 0,75 of the roof pressures of that internal pressure`, () => {
      for (const a of axes) for (const s of [1, -1] as const) for (const e of [1, -1] as const) {
        const c = find('autoLoad.windCase2Gcpi', { dir: direction(a.axis, s), e: sign(e), gcpi: sign(g) });
        expectRoof(roofPart(c), scaledAt(roofFor(a, s, g), 0.75));
        const otherSign = find('autoLoad.windCase2Gcpi', { dir: direction(a.axis, s), e: sign(e), gcpi: sign(-g) });
        expect(lateralPart(c)).toEqual(lateralPart(otherSign));
      }
    });

    it(`case 3 with GCpi ${sign(g)}: the larger roof pressure of the two axes at that internal pressure`, () => {
      for (const sx of [1, -1] as const) for (const sy of [1, -1] as const) {
        const c = find('autoLoad.windCase3Gcpi', { dirX: direction('x', sx), dirY: direction('y', sy), gcpi: sign(g) });
        expectRoof(roofPart(c), largerAt(roofFor(ax, sx, g), roofFor(ay, sy, g), 1));
        const otherSign = find('autoLoad.windCase3Gcpi', { dirX: direction('x', sx), dirY: direction('y', sy), gcpi: sign(-g) });
        expect(lateralPart(c)).toEqual(lateralPart(otherSign));
      }
    });

    it(`case 4 with GCpi ${sign(g)}: 0,75 of the case 3 roof pressure at that internal pressure`, () => {
      for (const sx of [1, -1] as const) for (const sy of [1, -1] as const) for (const e of [1, -1] as const) {
        const c = find('autoLoad.windCase4Gcpi', { dirX: direction('x', sx), dirY: direction('y', sy), e: sign(e), gcpi: sign(g) });
        expectRoof(roofPart(c), largerAt(roofFor(ax, sx, g), roofFor(ay, sy, g), 0.75));
        const otherSign = find('autoLoad.windCase4Gcpi', { dirX: direction('x', sx), dirY: direction('y', sy), e: sign(e), gcpi: sign(-g) });
        expect(lateralPart(c)).toEqual(lateralPart(otherSign));
      }
    });
  }

  it('every case of the plan is generated once per internal-pressure sign', () => {
    const count = (key: string) => run.cases.filter(c => c.nameKey === key).length;
    expect([count('autoLoad.windCase1Gcpi'), count('autoLoad.windCase2Gcpi'), count('autoLoad.windCase3Gcpi'), count('autoLoad.windCase4Gcpi')]).toEqual([8, 16, 8, 16]);
    expect(run.cases.filter(c => ['autoLoad.windCase2', 'autoLoad.windCase3', 'autoLoad.windCase4'].includes(c.nameKey))).toEqual([]);
  });

  it('a plan without roof carriers keeps one case per combination of direction and eccentricity', () => {
    const walls: WindModel = { nodes: m.nodes, elements: new Map([...m.elements].filter(([id]) => id <= 4)) };
    const out = windLoadCases({ model: walls, axes, set: 'all', directions: WIND_DIRECTIONS, tributaryWidth, speed: 45 });
    const keys = out.cases.map(c => c.nameKey);
    expect(keys.filter(k => k.endsWith('Gcpi'))).toEqual([]);
    expect([keys.filter(k => k === 'autoLoad.windCase1').length, keys.filter(k => k === 'autoLoad.windCase2').length, keys.filter(k => k === 'autoLoad.windCase3').length, keys.filter(k => k === 'autoLoad.windCase4').length]).toEqual([4, 8, 4, 8]);
  });

  it('a plan with roof carriers and GCpi = 0 keeps one case per combination of direction and eccentricity', () => {
    const noInternal = axes.map(a => ({ ...a, gcpi: 0 }));
    const out = windLoadCases({ model: m, axes: noInternal, set: 'all', directions: WIND_DIRECTIONS, tributaryWidth, speed: 45 });
    const keys = out.cases.map(c => c.nameKey);
    expect(keys.filter(k => k.endsWith('Gcpi'))).toEqual([]);
    expect([keys.filter(k => k === 'autoLoad.windCase1').length, keys.filter(k => k === 'autoLoad.windCase2').length, keys.filter(k => k === 'autoLoad.windCase3').length, keys.filter(k => k === 'autoLoad.windCase4').length]).toEqual([4, 8, 4, 8]);
    expect(keys).toHaveLength(24);
    for (const c of out.cases) expect(roofPart(c).length).toBeGreaterThan(0);
  });
});
