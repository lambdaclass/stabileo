import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadModelData, type LoadPlan } from '../../engine/loads/load-plan';
import { SITE } from '../../code-differential/adapters/loads';
import type { LoadFamilyChoice } from '../families/stacks';
import { frame, planInput, SEISMIC_ON } from './family-plan-helpers';

type Offset = NonNullable<LoadModelData['elements'] extends Map<number, infer E> ? (E extends { offset?: infer O } ? O : never) : never>;
type Vec = { x: number; y: number; z: number };
const NODAL = ['eurocode', 'turkey', 'brazil', 'mexico', 'india', 'colombia', 'peru', 'chile', 'bolivia', 'ecuador', 'bangladesh'] as const;
const BEAM = 5, BEAM_WEIGHT = 6 * 0.09 * 25, E = 0.4;

const along = (v: Vec, frame: 'global' | 'local' = 'global'): Offset => ({ frame, i: v, j: v });
function building(offsets: Record<number, Offset> = {}, storeys = 1, h = 3): LoadModelData {
  const m = frame(storeys, 6, h);
  for (const [id, offset] of Object.entries(offsets)) m.elements.get(Number(id))!.offset = offset;
  return { ...m, supports: new Map([1, 2, 3, 4].map((id) => [id, { nodeId: id }])) } as LoadModelData;
}
function plan(family: LoadFamilyChoice, model: LoadModelData, gravity: 'panels' | 'width' = 'panels'): LoadPlan {
  const site = SITE[family] as { codeInputs: Record<string, unknown>; seismic?: object };
  return buildLoadPlan(planInput(family, {
    model, codeInputs: site.codeInputs, tributaryWidth: 1.5, seismic: { ...SEISMIC_ON(false), ...site.seismic } as never,
    gravity: gravity === 'panels' ? { mode: 'panels', loadEveryPanel: true } : { mode: 'width' },
  }));
}
const centre = (p: LoadPlan) => p.levels.at(-1)!.centreOfMass!;
/** Force and moment about the corner at (0; 0) of every seismic case at the nodes. */
const actions = (p: LoadPlan, m: LoadModelData) => p.cases.flatMap((c, i) => (c.type !== 'E' ? [] : [p.nodal.filter((n) => n.caseIndex === i).reduce((a, n) => {
  const at = m.nodes.get(n.nodeId)!;
  return { x: a.x + n.fx, y: a.y + n.fy, m: a.m + at.x * n.fy - at.y * n.fx + (n.mz ?? 0) };
}, { x: 0, y: 0, m: 0 })]));

describe.each(NODAL)('%s: the mass of a beam set off from its nodes', (family) => {
  const plain = building(), out = building({ [BEAM]: along({ x: 0, y: -E, z: 0 }) });
  const before = plan(family, plain), after = plan(family, out), W = before.factors.seismicWeight!.value;

  it('is generated, with the weight and the base shear of the same building', () => {
    expect(after.blockedKeys.map((k) => k.key)).toEqual(before.blockedKeys.map((k) => k.key));
    expect(after.factors.seismicWeight!.value).toBe(W);
    expect(after.factors.baseShear?.value).toBe(before.factors.baseShear?.value);
  });

  it('turns the level by its weight times its offset', () => {
    const shift = BEAM_WEIGHT * E / W, a = actions(before, plain), b = actions(after, out);
    expect(a.length).toBeGreaterThan(0);
    expect(centre(before).y - centre(after).y).toBeCloseTo(shift, 9);
    expect(centre(after).x).toBeCloseTo(centre(before).x, 9);
    b.forEach((r, i) => {
      expect(r.x).toBeCloseTo(a[i]!.x, 9);
      expect(r.y).toBeCloseTo(a[i]!.y, 9);
      expect(r.m - a[i]!.m).toBeCloseTo(shift * r.x, 8);
    });
    expect(b.some((r) => Math.abs(r.x) > 1)).toBe(true);
  });

  it('is that of the beam drawn on its axis and tied to the corners', () => {
    const drawn = building();
    const e = drawn.elements.get(BEAM)!, [i, j] = [drawn.nodes.get(e.nodeI)!, drawn.nodes.get(e.nodeJ)!];
    drawn.nodes.set(101, { id: 101, x: i.x, y: i.y - E, z: i.z }); drawn.nodes.set(102, { id: 102, x: j.x, y: j.y - E, z: j.z });
    Object.assign(e, { nodeI: 101, nodeJ: 102 });
    const p = plan(family, drawn, 'width'), q = plan(family, out, 'width');
    expect(q.factors.seismicWeight!.value).toBeCloseTo(p.factors.seismicWeight!.value, 9);
    expect(centre(q).y).toBeCloseTo(centre(p).y, 9);
    expect(centre(q).x).toBeCloseTo(centre(p).x, 9);
  });

  it('keeps the storey of its nodes, however high it stands over them', () => {
    const low = building({}, 2, 0.4), high = building({ [BEAM]: along({ x: 0, y: 0, z: 0.22 }) }, 2, 0.4);
    const p = plan(family, low), q = plan(family, high);
    expect(q.levels.map((l) => l.selfWeightKN)).toEqual(p.levels.map((l) => l.selfWeightKN));
    expect(q.nodal).toEqual(p.nodal);
  });
});

describe('the length that weighs', () => {
  const ends: Offset = { frame: 'local', i: { x: 0.25, y: 0, z: 0 }, j: { x: -0.25, y: 0, z: 0 } };
  it('is the member between its rigid ends', () => {
    const W = plan('brazil', building()).factors.seismicWeight!.value, p = plan('brazil', building({ [BEAM]: ends }));
    expect(W - p.factors.seismicWeight!.value).toBeCloseTo(0.5 * 0.09 * 25, 9);
    expect(centre(p).x).toBeCloseTo(3, 9);
  });
  it('and the one set off only at one end weighs over the line between its ends', () => {
    const p = plan('brazil', building({ [BEAM]: { frame: 'global', j: { x: 0, y: -E, z: 0 } } }));
    const L = Math.hypot(6, E), w = L * 0.09 * 25, W = p.factors.seismicWeight!.value;
    expect(3 - centre(p).y).toBeCloseTo((W * 3 - (W - w - BEAM_WEIGHT) * 3 - BEAM_WEIGHT * 6 + w * E / 2) / W, 9);
  });
});

describe('CIRSOC: the earthquake of each member on the member', () => {
  const resultant = (p: LoadPlan, m: LoadModelData) => p.cases.flatMap((c, i) => {
    if (c.type !== 'E') return [];
    const r = { x: 0, y: 0, m: 0 };
    for (const d of p.distributed.filter((q) => q.caseIndex === i)) {
      const e = m.elements.get(d.elementId)!, a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!, L = Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
      const o = e.offset?.i ?? { x: 0, y: 0, z: 0 }, s = (d.b ?? L) - (d.a ?? 0), t = ((d.a ?? 0) + s / 2) / L;
      const fx = (d.qX ?? 0) * s, fy = (d.qY ?? 0) * s, x = a.x + o.x + t * (b.x - a.x), y = a.y + o.y + t * (b.y - a.y);
      r.x += fx; r.y += fy; r.m += x * fy - y * fx;
    }
    for (const n of p.nodal.filter((q) => q.caseIndex === i)) { const at = m.nodes.get(n.nodeId)!; r.x += n.fx; r.y += n.fy; r.m += at.x * n.fy - at.y * n.fx + (n.mz ?? 0); }
    return [r];
  });
  it('generates with a beam set off, and the torque is its force by its offset', () => {
    const plain = building(), out = building({ [BEAM]: along({ x: 0, y: -E, z: 0.2 }) });
    const p = plan('cirsoc', plain, 'width'), q = plan('cirsoc', out, 'width');
    expect(q.seismicModel!.levels.flatMap((l) => [...l.refusals])).toEqual([]);
    expect(q.factors.seismicWeight!.value).toBe(p.factors.seismicWeight!.value);
    const a = resultant(p, plain), b = resultant(q, out), W = p.factors.seismicWeight!.value;
    const top = q.seismicModel!.levels.at(-1)!, share = top.mass.filter((m) => m.kind === 'member' && m.elementId === BEAM).reduce((s, m) => s + (m.kind === 'member' ? (m.b - m.a) * (m.wi + m.wj) / 2 : 0), 0) / W;
    expect(share).toBeGreaterThan(0.1);
    expect(b.some((r) => Math.abs(r.x) > 1)).toBe(true);
    b.forEach((r, i) => {
      expect(r.x).toBeCloseTo(a[i]!.x, 9);
      expect(r.y).toBeCloseTo(a[i]!.y, 9);
      expect(r.m - a[i]!.m).toBeCloseTo(share * E * r.x, 6);
    });
  });
  it('the plan it turns in reaches the axis of the beam', () => {
    const q = plan('cirsoc', building({ [BEAM]: along({ x: 0, y: -E, z: 0 }) }), 'width');
    expect(q.seismicModel!.levels.at(-1)!.planWidth.y).toBeCloseTo(6 + E, 9);
    expect(plan('cirsoc', building({ [BEAM]: along({ x: 0, y: E, z: 0 }) }), 'width').seismicModel!.levels.at(-1)!.planWidth.y).toBeCloseTo(6, 9);
  });
});
