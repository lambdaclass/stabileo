import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { buildLoadPlan, type LoadModelData, type LoadPlan, type LoadPlanInput } from '../../engine/loads/load-plan';
import { LOAD_FAMILY_CHOICES, type LoadFamilyChoice } from '../families/stacks';
import { deferred } from '../../utils/deferred';
import { frame, otherRefusals, planInput } from './family-plan-helpers';
import { HAZARD, type Hazard } from './hazard-inputs';

const SAMPLES = { seed: 1012, numRuns: Number(process.env.SOUNDNESS_RUNS ?? 12) };
const WIND = { enabled: true, basicSpeed: 45, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as NonNullable<LoadPlanInput['wind']>;
const SEISMIC = { enabled: true, coefficient: 0, liveParticipation: null, directions: { x: true, y: true }, vertical: false } as NonNullable<LoadPlanInput['seismic']>;
const building = fc.record({ storeys: fc.integer({ min: 1, max: 6 }), bay: fc.double({ min: 4, max: 9, noNaN: true }), h: fc.double({ min: 2.6, max: 4, noNaN: true }) });
type Building = { storeys: number; bay: number; h: number };

const buildingModel = (family: LoadFamilyChoice, b: Building): LoadModelData => ({
  ...frame(b.storeys, b.bay, b.h),
  ...(family === 'cirsoc' ? { quads: new Map(Array.from({ length: b.storeys }, (_, s) => [s + 1, { id: s + 1, nodes: [5, 6, 7, 8].map((k) => k + 4 * s), thickness: 0.15, materialId: 1 }])) } : {}),
});
const inputOf = (family: LoadFamilyChoice, b: Building, z: Hazard, model = buildingModel(family, b)): LoadPlanInput => planInput(family, {
  codeInputs: z.codeInputs, model: { ...model, supports: new Map([1, 2, 3, 4].map((id) => [id, { nodeId: id }])) }, gravity: { mode: 'panels', loadEveryPanel: true }, wind: { ...WIND, ...z.wind }, ...(family === 'uk' ? {} : { seismic: { ...SEISMIC, ...z.seismic } }),
});

function badNumbers(v: unknown, path = '', out: string[] = []): string[] {
  if (typeof v === 'number') { if (!Number.isFinite(v)) out.push(`${path}=${v}`); }
  else if (v instanceof Map) for (const [k, x] of v) badNumbers(x, `${path}.${String(k)}`, out);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) badNumbers(x, `${path}.${k}`, out);
  return out;
}

interface Resultant { x: number; y: number; z: number }
function resultants(p: LoadPlan, model: LoadModelData): Resultant[] {
  const out = p.cases.map(() => ({ x: 0, y: 0, z: 0 }));
  const at = (l: { caseIndex?: number; caseType: string }) => out[l.caseIndex ?? p.cases.findIndex((c) => c.type === l.caseType)]!;
  const len = (id: number) => { const e = model.elements.get(id)!, a = model.nodes.get(e.nodeI)!, b = model.nodes.get(e.nodeJ)!; return Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)); };
  for (const d of p.distributed) {
    const L = (d.b ?? len(d.elementId)) - (d.a ?? 0), r = at(d);
    r.z += (d.q + (d.qJ ?? d.q)) / 2 * L; r.x += ((d.qX ?? 0) + (d.qXJ ?? d.qX ?? 0)) / 2 * L; r.y += ((d.qY ?? 0) + (d.qYJ ?? d.qY ?? 0)) / 2 * L;
  }
  for (const s of p.surface) {
    const [a, , c] = model.quads!.get(s.quadId)!.nodes.map((id) => model.nodes.get(id)!);
    const area = Math.abs((c!.x - a!.x) * (c!.y - a!.y)), dir = s.frame === 'global' ? s.dir! : [0, 0, -1] as const, r = at(s);
    r.x += s.q * area * dir[0]; r.y += s.q * area * dir[1]; r.z += s.q * area * dir[2];
  }
  for (const n of p.nodal) { const r = at(n); r.x += n.fx; r.y += n.fy; r.z += n.fz; }
  return out;
}
const typed = (p: LoadPlan, r: Resultant[], type: string) => r.filter((_, i) => p.cases[i]!.type === type);
const peak = (rs: Resultant[]) => Math.max(0, ...rs.map((r) => Math.hypot(r.x, r.y)));
const moved = (m: LoadModelData, f: (x: number, y: number) => [number, number]): LoadModelData => ({ ...m, nodes: new Map([...m.nodes].map(([k, n]) => { const [x, y] = f(n.x, n.y); return [k, { ...n, x, y }]; })) });
const close = (a: number, b: number, what: string) => expect(Math.abs(a - b), `${what}: ${a} against ${b}`).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(a), Math.abs(b)));

/** Buildings taller than the code's simplified method reaches: the plan names the limit instead of planning. */
const OUT_OF_REACH = ['loads.is.wind.blocked.slender', 'seismic.blocked.heightOverTable25'];

describe.each(LOAD_FAMILY_CHOICES)('%s: any building at any site the code covers', (family) => {
  const sampled = deferred(() => fc.sample(fc.tuple(building, HAZARD[family]), SAMPLES).map(([b, z]) => {
    const m = buildingModel(family, b), p = buildLoadPlan(inputOf(family, b, z, m));
    return { b, z, m, p, r: resultants(p, m) };
  }).filter((s) => !otherRefusals(s.p).some((k) => OUT_OF_REACH.includes(k))));
  const each = (check: (b: Building, z: Hazard, p: LoadPlan, r: Resultant[], m: LoadModelData) => void) => {
    for (const s of sampled()) {
      try { check(s.b, s.z, s.p, s.r, s.m); } catch (e) { throw new Error(`${JSON.stringify([s.b, s.z])}\n${(e as Error).message}`); }
    }
  };

  it('is planned, with every number finite, wind and earthquake present and in both senses', () => {
    expect(sampled().length).toBeGreaterThan(SAMPLES.numRuns / 2);
    each((_b, _z, p, r) => {
      expect(otherRefusals(p)).toEqual([]);
      expect(badNumbers(p)).toEqual([]);
      for (const type of family === 'uk' ? ['W'] : ['W', 'E']) {
        const rs = typed(p, r, type);
        expect(peak(rs), type).toBeGreaterThan(0);
        for (const axis of ['x', 'y'] as const) if (type === 'W') close(Math.max(...rs.map((c) => c[axis])), -Math.min(...rs.map((c) => c[axis])), `${type} ${axis}`);
      }
    });
  });

  it('dead and live loads add up to the pressure times the floors', () => {
    each((b, _z, p, r) => {
      const floors = b.storeys * b.bay * b.bay;
      const live = p.factors.occupancy.value + (p.factors.partitionLive?.value ?? 0);
      const L = typed(p, r, 'L').concat(typed(p, r, 'Lr')).reduce((s, c) => s - c.z, 0);
      close(L, live * floors, 'live');
      close(typed(p, r, 'D').reduce((s, c) => s - c.z, 0), p.factors.deadTotal.value * floors, 'dead');
    });
  });

  it('the base shear is what the seismic cases push, no more than the weight times three', () => {
    if (family === 'uk') return;
    each((_b, _z, p, r) => {
      const v = p.factors.baseShear!.value, w = p.factors.seismicWeight!.value;
      const along = Math.max(...typed(p, r, 'E').map((c) => Math.max(Math.abs(c.x), Math.abs(c.y))));
      const rho = (({ elf, asce7 }: { elf?: { rho: number }; asce7?: { rho: number } }) => elf?.rho ?? asce7?.rho ?? 1)(p.seismic as object);
      close(along, v * rho, 'base shear');
      expect(v / w).toBeGreaterThan(0.001);
      expect(v / w).toBeLessThan(3);
    });
  });

  it('moving the building in plan changes nothing; turning it a quarter swaps the axes', () => {
    each((b, z, p, r, m) => {
      const at = (f: (x: number, y: number) => [number, number]) => { const mm = moved(m, f), q = buildLoadPlan(inputOf(family, b, z, mm)); return { q, r: resultants(q, mm) }; };
      const far = at((x, y) => [x + 137.5, y - 61.25]);
      expect(far.q.cases.map((c) => c.type)).toEqual(p.cases.map((c) => c.type));
      far.r.forEach((c, i) => { for (const k of ['x', 'y', 'z'] as const) close(c[k], r[i]![k], `case ${i} ${k}`); });
      const turned = at((x, y) => [-y, x]);
      if (family !== 'chile') for (const type of ['W', 'E']) close(peak(typed(turned.q, turned.r, type)), peak(typed(p, r, type)), `turned ${type}`);
    });
  });

  it('every combination carries every permanent load, and each variable action enters one', () => {
    each((_b, _z, p) => {
      expect(p.combinations.length).toBeGreaterThan(0);
      const strength = p.combinations.filter((c) => (c.purpose ?? 'strength') === 'strength');
      for (const c of strength) expect(c.terms.some((t) => t.symbol === 'D' && t.factor > 0), c.label).toBe(true);
      for (const type of new Set(p.cases.map((c) => c.type))) expect(strength.some((c) => c.terms.some((t) => t.symbol === type)), `${type} in none`).toBe(true);
    });
  });
});

describe('the wind on the members stays a list the model can hold', () => {
  const lean = (m: LoadModelData): LoadModelData => ({ ...m, nodes: new Map([...m.nodes].map(([k, n]) => [k, { ...n, x: 3 + (n.x - 3) * (1 - 0.02 * (n.z ?? 0)) }])) });
  const count = (family: LoadFamilyChoice, m: LoadModelData, z: Hazard, wind: object = {}) => {
    const p = buildLoadPlan(planInput(family, { model: m, codeInputs: z.codeInputs, wind: { ...WIND, ...z.wind, ...wind } as never }));
    const W = p.cases.filter((c) => c.type === 'W').length, loads = p.distributed.filter((d) => d.caseType === 'W').length;
    expect(W).toBeGreaterThan(0);
    expect(loads).toBeGreaterThan(0);
    return loads / (W * m.elements.size);
  };
  it.each(LOAD_FAMILY_CHOICES)('%s: plumb and leaning columns, a few stretches a member', (family) => {
    const z = fc.sample(HAZARD[family], { seed: 7, numRuns: 1 })[0]!;
    for (const m of [frame(6, 6, 3), lean(frame(6, 6, 3))]) {
      if (family === 'eurocode' || family === 'uk' || !buildLoadPlan(planInput(family, { model: m, codeInputs: z.codeInputs, wind: { ...WIND, ...z.wind } })).distributed.some((d) => d.caseType === 'W')) continue;
      expect(count(family, m, z)).toBeLessThan(8);
    }
  });
  it.each(['squareNormal', 'squareDiagonal', 'hexOct', 'roundSmooth', 'roundVeryRough'] as const)('a %s chimney, down to the diameter where the drag of a round one jumps', (section) => {
    for (const bay of [0.14, 0.145, 0.15, 0.16, 0.17, 1.5]) expect(count('cirsoc', frame(6, bay, 3), { codeInputs: {}, wind: {}, seismic: {} }, { structure: { kind: 'chimney', section } })).toBeLessThan(8);
  });
});
