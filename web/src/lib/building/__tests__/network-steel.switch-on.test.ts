import { beforeEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { commitNetwork, currentNetwork } from '../network/current';
import { passStates } from '../network/pass-state';
import { jointHits } from '../network/steel';
import { axesOf, placeNetwork } from '../network/solids';
import { emptyNetwork, type NetworkData, type Section } from '../network/types';
import { seatMembers } from '../../store/member-seats';
import { exampleShed, exampleSteel } from '../examples-steel';
import { currentBuilding } from '../project';
import { add, cross, dot, sub, unit, type Vec3 } from '../solids';
import { currentSteel } from '../steel/current';
import { along, standsAt, type Plate } from '../steel/fab';
import type { SteelJoint } from '../steel/types';

const tr = (k: string) => k;
const network = (size: Section, a: Vec3, b: Vec3, more = {}): NetworkData => {
  const levelId = currentBuilding().levels[0]!.id, z = currentBuilding().levels[0]!.z, j = (id: string, p: Vec3) => ({ id, levelId, x: p[0], y: p[1], h: p[2] - z });
  return { ...emptyNetwork(), systems: [{ id: 's', name: 'S', service: 'cold', size, ...more }], joints: [j('a', a), j('b', b)], runs: [{ id: 'r', systemId: 's', a: 'a', b: 'b' }] };
};
const met = (size: Section, a: Vec3, b: Vec3, more = {}) => { commitNetwork(network(size, a, b, more)); return currentNetwork().meetings; };
const hits = (size: Section, a: Vec3, b: Vec3) => jointHits(placeNetwork(network(size, a, b), currentBuilding().levels), currentSteel());
const inPlate = (p: Plate, q: Vec3, ease: number): boolean => {
  const d = sub(q, p.o), x = dot(d, p.u), y = dot(d, p.v), ring = p.outline;
  if (Math.abs(dot(d, p.n)) > p.t / 2 - ease) return false;
  let inside = false;
  for (let i = 0, l = ring.length - 1; i < ring.length; l = i++) {
    const [ax, ay] = ring[i]!, [bx, by] = ring[l]!, ex = bx - ax, ey = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    if (Math.hypot(x - ax - ex * k, y - ay - ey * k) < ease) return false;
    if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) inside = !inside;
  }
  return inside;
};
const inBolt = (j: SteelJoint, q: Vec3, ease: number) => j.bolts.some((b) => { const d = sub(q, b.at), s = dot(d, b.n), r = sub(d, [b.n[0] * s, b.n[1] * s, b.n[2] * s]); return Math.abs(s) < b.grip / 2 && Math.hypot(...r) < b.d / 2 - ease; });

beforeEach(() => { modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; });

describe('what runs by a steel beam', () => {
  it('goes through its web as a pass nobody has checked, and through a flange not at all', async () => {
    await exampleSteel(tr);
    const at = (z: number) => met({ d: 0.1 }, [1.75, -1, z], [1.75, 1, z]), beam = (m: ReturnType<typeof met>) => m.filter((x) => x.what === 'beam');
    const web = beam(at(3.8));
    expect(web).toMatchObject([{ kind: 'pass', opening: { round: true } }]);
    expect(web[0]!.long).toBeLessThan(0.02); expect(currentBuilding().byUid.get(web[0]!.other)?.kind).toBe('beam');
    expect(passStates().get(web[0]!.id)).toBe('noCheck');
    expect(beam(at(3.97))).toMatchObject([{ kind: 'clash' }]);
    expect(beam(at(4.06))).toEqual([]); expect(beam(at(3.54))).toEqual([]);
  });
  it('is met once along a beam that the model parts, by the element that is there', async () => {
    await exampleSteel(tr);
    for (const x of [1.75, 5.25, 8.7, 19.3]) { const m = met({ d: 0.05 }, [x, -1, 3.8], [x, 1, 3.8]).filter((q) => q.what === 'beam'); expect(m.length).toBe(1); const box = currentBuilding().byUid.get(m[0]!.other)!.box!; expect(box[0]).toBeLessThan(x); expect(box[3]).toBeGreaterThan(x); }
  });
  it('is one clash with a column, and not one for each of its flanges', async () => {
    await exampleSteel(tr);
    for (const way of [[1, 0, 0], [0, 1, 0], [0.6, 0.8, 0]] as Vec3[]) { const c: Vec3 = [7, 6, 1.5]; expect(met({ d: 0.05 }, along(c, [way, -1]), along(c, [way, 1]))).toMatchObject([{ kind: 'clash', what: 'column' }]); }
  });
  it('meets a purlin where it lies, over the rafter, and not at its axis in the model', async () => {
    await exampleShed(tr);
    seatMembers([...modelStore.elements.values()].filter((e) => e.seat).map((e) => e.id), null);
    const bar = [...currentSteel().bars.values()].find((b) => Math.hypot(...b.move) > 0.1 && Math.abs(b.x[1]) > 0.99)!, p = standsAt(bar), mid = along(p, [bar.x, 3]), model = along(bar.a, [bar.x, 3]), of = (q: Vec3) => met({ d: 0.02 }, add(q, [-0.1, 0, 0]), add(q, [0.1, 0, 0]));
    expect(of(mid).length).toBeGreaterThan(0); expect(of(model)).toEqual([]);
  });
});

describe('what holds the steel together', () => {
  it.each([['building', exampleSteel], ['shed', exampleShed]] as const)('a pipe into any bolt of the %s is a clash with its joint', async (_, open) => {
    await open(tr);
    const kinds = new Map<string, SteelJoint[]>();
    for (const j of currentSteel().joints) if (j.bolts.length) kinds.set(j.kind, [...(kinds.get(j.kind) ?? []), j]);
    expect(kinds.size).toBeGreaterThan(3);
    for (const list of kinds.values()) for (const j of list.slice(0, 4)) for (const b of j.bolts) {
      const { s } = axesOf(b.n), end = along(b.at, [b.n, b.grip / 2 + (b.anchor ? 0.9 : 0.3) * b.d]);
      expect(hits({ d: 0.01 }, along(end, [s, -0.5]), along(end, [s, 0.5])).map((h) => h.joint.id)).toContain(j.id);
    }
  });
  it('is met exactly when the run shares room with it', async () => {
    await exampleSteel(tr);
    const joints = currentSteel().joints.filter((j) => j.parts.length), n = (r: number) => fc.double({ min: -r, max: r, noNaN: true });
    let some = 0, none = 0;
    fc.assert(fc.property(fc.nat(joints.length - 1), fc.tuple(n(0.3), n(0.3), n(0.3)), fc.tuple(n(1), n(1), n(1)).filter((v) => Math.hypot(...v) > 0.2), fc.double({ min: 0.015, max: 0.12, noNaN: true }), (i, off, way, d) => {
      const j = joints[i]!, u = unit(way as Vec3), c = add(j.at, off as Vec3), { s, t } = axesOf(u), got = hits({ d }, along(c, [u, -0.4]), along(c, [u, 0.4])).some((h) => h.joint === j);
      let inside = false;
      for (let k = -40; k <= 40 && !inside; k++) for (const r of [0, 0.35, 0.7, 0.9]) for (let a = 0; a < 8 && !inside; a++) { const q = along(c, [u, k / 100.5], [s, (r * d / 2) * Math.cos((a * Math.PI) / 4)], [t, (r * d / 2) * Math.sin((a * Math.PI) / 4)]); inside = j.parts.some((p) => inPlate(p, q, 0.004)) || inBolt(j, q, 0.004); }
      if (inside) { some++; expect(got).toBe(true); } else if (!got) none++;
    }), { numRuns: 400, seed: 7 });
    expect(some).toBeGreaterThan(40); expect(none).toBeGreaterThan(40);
  });
  it('lets by what is apart from it, and counts the insulation', async () => {
    await exampleSteel(tr);
    const j = currentSteel().joints.find((x) => x.kind === 'endPlate')!, p = j.parts[0]!, x = Math.max(...p.outline.map((q) => q[0])), y = Math.max(...p.outline.map((q) => q[1])), along1 = Math.abs(p.u[2]) > 0.9 ? p.v : p.u, reach = along1 === p.u ? y : x, out = along1 === p.u ? p.v : p.u;
    const at = (gap: number) => { const c = along(p.o, [out, reach + gap + 0.025]); return [along(c, [cross(p.n, out), -0.2]), along(c, [cross(p.n, out), 0.2])] as const; }, of = (gap: number, more = {}) => met({ d: 0.05 }, ...at(gap), more).filter((m) => m.what === 'joint' && m.other === j.id);
    expect(of(0.005)).toEqual([]); expect(of(-0.01)).toMatchObject([{ kind: 'clash', joint: { kind: 'endPlate' } }]); expect(of(0.005, { insulation: 0.02 })).toHaveLength(1);
  });
});

describe('the steel in hand', () => {
  it('is made once until the model changes', async () => {
    await exampleSteel(tr);
    const m = currentSteel();
    commitNetwork(network({ d: 0.1 }, [1, -1, 1], [1, 1, 1]));
    expect(currentSteel()).toBe(m);
    modelStore.updateElement([...modelStore.elements.keys()][0]!, { type: 'truss' } as never);
    expect(currentSteel()).not.toBe(m);
  });
});
