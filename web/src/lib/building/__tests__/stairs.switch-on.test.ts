import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { preparePlatesForAnalysis } from '../../store/physical-plates';
import { ensurePhysicalModel } from '../../store/plates-from-shells';
import { syncDefinedLoadsForAnalysis } from '../../store/defined-loads';
import { slabOutlines } from '../../model/building/slab-outlines';
import { layoutCirculation } from '../../model/building/circulation';
import { polygonArea } from '../../engine/physical/physical-frame';
import { currentBuilding, startBuilding } from '../project';
import { addBeam, addColumn, addSlab, removeStructure } from '../edit-structure';
import { copyStorey } from '../copy-storey';
import { stairSolids } from '../stair-solids';
import { boundsOf, volumeOf } from '../solids';
import { HEADROOM, addStair, stairSpec, wayUp } from '../stairs';

const levels = () => currentBuilding().levels, slab = () => currentBuilding().elements.find((e) => e.kind === 'slab')!;
const C = [[0, 0], [7, 0], [7, 6], [0, 6]] as const, o = { width: 1.1, waist: 0.15, live: 3 };
const U = [{ x: 2, y: 1 }, { x: 2, y: 4.4 }, { x: 3.4, y: 4.4 }, { x: 3.4, y: 1 }], STRAIGHT = [{ x: 3, y: 0.8 }, { x: 3, y: 5 }];
function floor(): void {
  for (const [x, y] of C) addColumn({ x, y }, levels()[0]!.id, 0.3, 0.3);
  C.forEach(([x, y], i) => { const [u, v] = C[(i + 1) % 4]!; addBeam({ x, y }, { x: u, y: v }, levels()[1]!.id, 0.25, 0.5); });
  addSlab(C.map(([x, y]) => ({ x, y })), levels()[1]!.id, 0.18);
}
function solved() {
  expect(preparePlatesForAnalysis(ensurePhysicalModel)).toMatchObject({ ok: true }); syncDefinedLoadsForAnalysis();
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  return r;
}
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  startBuilding({ storeys: 2, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
});

describe('the body of a stair', () => {
  it('is its slab and its steps, each step once, in either sense', () => {
    for (const up of [true, false]) {
      const spec = { ...stairSpec(U, levels()[0]!.id, 1.1)!, ...(up ? {} : { zFrom: 3, zTo: 0 }) }, l = layoutCirculation(spec), body = stairSolids(l, 1.1, 0.15);
      const flights = l.flights.reduce((t, f) => { const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y), H = Math.abs(f.zB - f.zA); return t + 1.1 * (0.15 * Math.hypot(L, H) + (L * H) / 2 / f.risers!); }, 0);
      expect(volumeOf(body)).toBeCloseTo(flights + l.landings.reduce((t, x) => t + polygonArea({ outer: x.corners.map((c) => [c.x, c.y] as [number, number]), holes: [] }) * 0.15, 0), 6);
      const b = boundsOf(body)!; expect(b.max[2]).toBeCloseTo(3, 9); expect(body.length).toBe(l.risers + l.flights.length + l.landings.length);
    }
  });
});

describe('the slab over a stair', () => {
  it.each([['straight', STRAIGHT], ['with a half landing', U]] as const)('%s: is opened where the steps lack headroom, and the two stay joined', (_n, path) => {
    floor(); const before = slab().volume, r = addStair([...path], levels()[0]!.id, o);
    if ('problem' in r) throw new Error(r.problem);
    expect(r.covered).toBe(false); expect(r.opened).toBeGreaterThan(1.5);
    expect(before - slab().volume).toBeCloseTo(r.opened * 0.18, 3);
    const way = wayUp(layoutCirculation(stairSpec([...path], levels()[0]!.id, o.width)!), o.width, 3, 0.18);
    expect(way.reduce((s, p) => s + polygonArea(p), 0)).toBeCloseTo(r.opened, 3);
    const a = solved(), head = path.at(-1)!, top = [...modelStore.nodes.values()].filter((n) => Math.abs((n.z ?? 0) - 3) < 1e-6 && Math.hypot(n.x - head.x, n.y - head.y) < 0.6);
    expect(top.length).toBeGreaterThan(1);
    for (const n of top) expect(Math.abs(a.displacements.find((d) => d.nodeId === n.id)!.uz)).toBeLessThan(0.02);
    const live = a.reactions.reduce((s, x) => s + x.fz, 0); expect(live).toBeGreaterThan(5);
  });
  it('the strip between two flights side by side goes with them, and a wide well stays', () => {
    const area = (x: number) => wayUp(layoutCirculation(stairSpec([{ x: 2, y: 1 }, { x: 2, y: 4.4 }, { x, y: 4.4 }, { x, y: 1 }], levels()[0]!.id, 1.1)!), 1.1, 3, 0.18);
    expect(area(3.4).every((p) => p.holes.length === 0 && p.outer.length <= 8)).toBe(true);
    const tongue = (x: number) => area(x).some((p) => p.outer.some(([px, py]) => Math.abs(px - 2.55) < 1e-3 && py > 3 && py < 4));
    expect([tongue(3.4), tongue(4.6)]).toEqual([false, true]);
  });
  it('the opening starts where the head clears the slab', () => {
    const way = wayUp(layoutCirculation(stairSpec(STRAIGHT, levels()[0]!.id, 1.1)!), 1.1, 3, 0.18), ys = way.flatMap((p) => p.outer.map((q) => q[1]));
    expect(Math.max(...ys)).toBeCloseTo(5, 6); expect(Math.min(...ys)).toBeCloseTo(0.8 + 4.2 * ((3 - 0.18 - HEADROOM) / 3), 2);
  });
  it('is closed again when the stair goes, and by one undo', () => {
    floor(); const whole = slab().volume, r = addStair(STRAIGHT, levels()[0]!.id, o), nodes = modelStore.nodes.size;
    if ('problem' in r) throw new Error(r.problem);
    removeStructure(currentBuilding().elements.filter((e) => e.kind === 'stair'));
    expect(slab().volume).toBeCloseTo(whole, 6); expect(slabOutlines()[0]!.holes).toEqual([]); expect(modelStore.nodes.size).toBeLessThan(nodes);
    historyStore.undo(); expect(slabOutlines()[0]!.holes).toHaveLength(1);
    historyStore.undo(); expect(slab().volume).toBeCloseTo(whole, 6);
  });
  it('a stair at the edge bites the outline instead, and one that would part the slab in two is told', () => {
    floor(); const edge = addStair([{ x: 6.45, y: 0.5 }, { x: 6.45, y: 4.7 }], levels()[0]!.id, o);
    expect(edge).toMatchObject({ covered: false }); expect(slabOutlines()[0]!.pts.length + slabOutlines()[0]!.holes.length).toBeGreaterThan(4);
    historyStore.undo();
    expect(addStair([{ x: 3, y: -3 }, { x: 3, y: 8 }], levels()[0]!.id, { ...o, width: 1.1 })).toMatchObject({ covered: true });
  });
  it('a slab drawn after the stair is opened too, and joined', () => {
    addStair(STRAIGHT, levels()[0]!.id, o); floor();
    expect(slabOutlines()[0]!.holes).toHaveLength(1); solved();
  });
  it('copied with its storey, each floor gets its stair and its hole', () => {
    floor(); addStair(U, levels()[0]!.id, o); copyStorey(levels()[0]!.id, [levels()[1]!.id]);
    const b = currentBuilding(); expect(b.elements.filter((e) => e.kind === 'stair').map((e) => e.levelId)).toEqual([levels()[0]!.id, levels()[1]!.id]);
    const [a, c] = slabOutlines(); expect([a!.holes.length, c!.holes.length]).toEqual([1, 1]);
    const v = b.elements.filter((e) => e.kind === 'slab').map((e) => e.volume); expect(v[0]).toBeCloseTo(v[1]!, 4); solved();
    copyStorey(levels()[0]!.id, [levels()[1]!.id]); expect(currentBuilding().elements.filter((e) => e.kind === 'stair')).toHaveLength(2);
  });
  it('a second stair beside the first opens its own hole', () => {
    floor(); addStair([{ x: 1.5, y: 0.8 }, { x: 1.5, y: 5 }], levels()[0]!.id, o); addStair([{ x: 5, y: 0.8 }, { x: 5, y: 5 }], levels()[0]!.id, o);
    expect(slabOutlines()[0]!.holes).toHaveLength(2); solved();
  });
});
