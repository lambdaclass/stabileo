import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Building, BuildingElement } from '../building';
import { meetings, nearest } from '../network/clashes';
import { drainFaults } from '../network/drains';
import { addJoint, connected, drawTo, grab, joinJoints, moveRuns, removeRuns, riseTo, runLength, splitRun, tidy } from '../network/route';
import { placeNetwork } from '../network/solids';
import { emptyNetwork, type NetworkData, type Section, type Service } from '../network/types';
import { boundsOf, prism, volumeOf, type Vec3 } from '../solids';

const levels = [{ id: 'l0', name: 'PB', z: 0 }, { id: 'l1', name: 'P1', z: 3 }, { id: 'l2', name: 'P2', z: 6 }];
const ids = () => { let n = 0; return (p: string) => `${p}${++n}`; };
const system = (service: Service, size: Section, more = {}) => ({ id: service, name: service, service, size, ...more });
const start = (...systems: NetworkData['systems']): NetworkData => ({ ...emptyNetwork(), systems });
const z = (net: NetworkData, joint: string) => { const j = net.joints.find((x) => x.id === joint)!; return levels.find((l) => l.id === j.levelId)!.z + j.h; };

describe('drawing a network', () => {
  it('a route is its corners, and its elbows come by themselves', () => {
    const id = ids(), a = addJoint(start(system('cold', { d: 0.032 })), { levelId: 'l0', x: 0, y: 0, h: 2.6 }, id);
    const b = drawTo(a.net, levels, 'cold', a.joint, { spot: { levelId: 'l0', x: 4, y: 0 } }, id), c = drawTo(b.net, levels, 'cold', b.joint, { spot: { levelId: 'l0', x: 4, y: 3 } }, id);
    const p = placeNetwork(c.net, levels);
    expect(p.runs.map((r) => r.length)).toEqual([4, 3]);
    expect(p.fittings.filter((f) => f.kind === 'elbow').map((f) => Math.round(f.turn!))).toEqual([90]);
    expect(p.fittings.filter((f) => f.kind === 'end').length).toBe(2);
    expect(c.net.joints.every((j) => j.h === 2.6)).toBe(true);
  });

  it('a branch opens the run it leaves from, and taking it away makes the run one again', () => {
    const id = ids(), a = addJoint(start(system('cold', { d: 0.032 })), { levelId: 'l0', x: 0, y: 0, h: 2.6 }, id), main = drawTo(a.net, levels, 'cold', a.joint, { spot: { levelId: 'l0', x: 6, y: 0 } }, id);
    const held = grab(main.net, levels, 'cold', { x: 2, y: 0.05 }, 0.1, { z0: 0, z1: 3 }, 2.6);
    expect(held).toMatchObject({ run: main.net.runs[0]!.id, at: [2, 0, 2.6] });
    const open = splitRun(main.net, levels, main.net.runs[0]!.id, (held as { at: Vec3 }).at, id), branch = drawTo(open.net, levels, 'cold', open.joint, { spot: { levelId: 'l0', x: 2, y: 3 } }, id);
    expect(placeNetwork(branch.net, levels).fittings.find((f) => f.joint === open.joint)!.kind).toBe('tee');
    expect(connected(branch.net, branch.net.runs[0]!.id).size).toBe(3);
    const back = removeRuns(branch.net, levels, new Set([branch.net.runs.find((r) => r.b === branch.joint)!.id]));
    expect(back.runs.length).toBe(1); expect(back.joints.length).toBe(2); expect(runLength(back, levels, back.runs[0]!)).toBeCloseTo(6, 9);
  });

  it('what runs by its own weight falls as it is drawn, and comes down to the main it joins', () => {
    const id = ids(), waste = system('waste', { d: 0.11 }, { fall: 0.02 }), a = addJoint(start(waste), { levelId: 'l1', x: 0, y: 0, h: -0.3 }, id);
    const b = drawTo(a.net, levels, 'waste', a.joint, { spot: { levelId: 'l1', x: 5, y: 0 } }, id);
    expect(z(b.net, b.joint)).toBeCloseTo(2.7 - 0.1, 9);
    const c = addJoint(b.net, { levelId: 'l1', x: 2, y: 4, h: 0.5 }, id), at: Vec3 = [2, 0, 2.66], open = splitRun(c.net, levels, b.net.runs[0]!.id, at, id);
    const d = drawTo(open.net, levels, 'waste', c.joint, { joint: open.joint }, id), drop = placeNetwork(d.net, levels).runs.filter((r) => Math.abs(r.a[2] - r.b[2]) > 0.1);
    expect(drop.length).toBe(1); expect(drop[0]!.a.slice(0, 2)).toEqual([2, 0]);
    expect(drop[0]!.a[2]).toBeCloseTo(3.5 - 0.08, 9); expect(drop[0]!.b[2]).toBeCloseTo(2.66, 9);
  });

  it('a riser takes its height from the storey it reaches, and follows when that storey is raised', () => {
    const id = ids(), a = addJoint(start(system('rain', { d: 0.11 })), { levelId: 'l0', x: 1, y: 1, h: 0.2 }, id), up = riseTo(a.net, levels, 'rain', a.joint, 'l2', 0.5, id);
    expect(placeNetwork(up.net, levels).runs[0]!.length).toBeCloseTo(6.3, 9);
    expect(placeNetwork(up.net, levels.map((l) => (l.id === 'l2' ? { ...l, z: 7 } : l))).runs[0]!.length).toBeCloseTo(7.3, 9);
    expect(riseTo(a.net, levels, 'rain', a.joint, 'l0', 0.2, id).joint).toBe(a.joint);
  });

  it('moving a run carries its riser along and stretches the rest', () => {
    const id = ids(), a = addJoint(start(system('cold', { d: 0.03 })), { levelId: 'l0', x: 0, y: 0, h: 1 }, id), up = riseTo(a.net, levels, 'cold', a.joint, 'l0', 2.5, id), along = drawTo(up.net, levels, 'cold', up.joint, { spot: { levelId: 'l0', x: 4, y: 0 } }, id);
    const moved = moveRuns(along.net, new Set([along.net.runs[1]!.id]), [0, 1, 0]), p = placeNetwork(moved, levels);
    expect(p.runs.map((r) => r.length)).toEqual([1.5, 4]); expect(p.runs.every((r) => r.a[1] === 1 && r.b[1] === 1)).toBe(true);
    expect(placeNetwork(moveRuns(along.net, new Set([along.net.runs[1]!.id]), [0, 0, 0.2]), levels).runs[0]!.length).toBeCloseTo(1.7, 9);
  });

  it('a change of size is a reducer, two sizes in line are not made one, and a run joins two points once', () => {
    const id = ids(); let net = start(system('supply', { w: 0.4, h: 0.3 })); const j = [0, 3, 6].map((x) => { const r = addJoint(net, { levelId: 'l0', x, y: 0, h: 2.5 }, id); net = r.net; return r.joint; });
    net = joinJoints(joinJoints(net, 'supply', j[0]!, j[1]!, id), 'supply', j[1]!, j[2]!, id, { w: 0.3, h: 0.2 });
    expect(joinJoints(net, 'supply', j[1]!, j[0]!, id)).toBe(net);
    expect(tidy(net, levels).runs.length).toBe(2);
    expect(placeNetwork(net, levels).fittings.find((f) => f.joint === j[1])!.kind).toBe('reducer');
    expect(volumeOf(placeNetwork(net, levels).runs[0]!.solids)).toBeCloseTo(0.4 * 0.3 * 3, 9);
  });

  it('an elbow of any turn stays within its runs and joins them', () => {
    fc.assert(fc.property(fc.double({ min: -3, max: 3, noNaN: true }), fc.double({ min: -3, max: 3, noNaN: true }), fc.double({ min: -2, max: 2, noNaN: true }), fc.boolean(), (x, y, h, round) => {
      fc.pre(Math.hypot(x, y, h) > 0.3);
      const id = ids(), size: Section = round ? { d: 0.1 } : { w: 0.3, h: 0.2 }; let net = start(system('supply', size)); const j = [[-2, 0, 1], [0, 0, 1], [x, y, 1 + h]].map(([px, py, ph]) => { const r = addJoint(net, { levelId: 'l0', x: px!, y: py!, h: ph! }, id); net = r.net; return r.joint; });
      net = joinJoints(joinJoints(net, 'supply', j[0]!, j[1]!, id), 'supply', j[1]!, j[2]!, id);
      const p = placeNetwork(net, levels), elbow = p.fittings.find((f) => f.joint === j[1])!;
      if (elbow.kind !== 'elbow') return;
      const first = elbow.solids[0]!, last = elbow.solids[elbow.solids.length - 1]!, middle = (r: Vec3[]): Vec3 => [0, 1, 2].map((k) => r.reduce((s, q) => s + q[k]!, 0) / r.length) as Vec3, end = (s: typeof first): Vec3 => middle(s.base.map((q) => [q[0] + s.extrude[0], q[1] + s.extrude[1], q[2] + s.extrude[2]]));
      const from = end(p.runs[0]!.solids[0]!), to = middle(p.runs[1]!.solids[0]!.base), a = middle(first.base), b = end(last);
      for (const k of [0, 1, 2]) { expect(a[k]).toBeCloseTo(from[k]!, 6); expect(b[k]).toBeCloseTo(to[k]!, 6); }
    }), { numRuns: 200 });
  });
});

describe('what runs by its own weight', () => {
  const drain = (heights: number[], links: Array<[number, number]>): NetworkData => ({ systems: [system('waste', { d: 0.11 }, { fall: 0.02 })], joints: heights.map((h, i) => ({ id: `${i}`, levelId: 'l0', x: i, y: 0, h })), runs: links.map(([a, b], i) => ({ id: `r${i}`, systemId: 'waste', a: `${a}`, b: `${b}` })) });
  it('falls enough on both sides of what is asked', () => {
    expect(drainFaults(drain([1, 0.98], [[0, 1]]), levels)).toEqual([]);
    expect(drainFaults(drain([1, 0.981], [[0, 1]]), levels)).toMatchObject([{ kind: 'flat', run: 'r0', fall: expect.closeTo(0.019, 9), asked: 0.02 }]);
  });
  it('has one way out: a low point elsewhere holds water', () => {
    expect(drainFaults(drain([1, 0.9, 1, 0.5], [[0, 1], [1, 2], [2, 3]]), levels)).toMatchObject([{ kind: 'sag', joint: '1' }]);
    expect(drainFaults(drain([1, 0.9, 0.8, 0.5], [[0, 1], [1, 2], [2, 3]]), levels)).toEqual([]);
  });
});

const element = (uid: string, kind: string, box: [number, number, number, number, number, number], more: Partial<BuildingElement> = {}): BuildingElement => {
  const [x0, y0, z0, x1, y1, z1] = box, solids = [prism({ outer: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], holes: [] }, z0, z1)];
  return { uid, source: 'structure', ref: uid, kind, mark: uid, levelId: 'l0', solids, volume: volumeOf(solids), box, ...more };
};
const building = (...elements: BuildingElement[]): Building => ({ levels, elements, byUid: new Map(elements.map((e) => [e.uid, e])), register: [] });
function line(size: Section, a: Vec3, b: Vec3, service: Service = 'cold', more = {}): NetworkData {
  const id = ids(); let net = start(system(service, size, more)); const j = [a, b].map(([x, y, h]) => { const r = addJoint(net, { levelId: 'l0', x, y, h }, id); net = r.net; return r.joint; });
  return joinJoints(net, service, j[0]!, j[1]!, id);
}
const met = (net: NetworkData, b: Building) => meetings(net, placeNetwork(net, levels), b);

describe('what a network meets', () => {
  const beam = element('b', 'beam', [0, -0.1, 2.4, 6, 0.1, 2.9], { piece: { axis: { a: { x: 0, y: 0 }, b: { x: 6, y: 0 } } } as BuildingElement['piece'] });
  const slab = element('s', 'slab', [0, 0, 2.9, 6, 6, 3.05]);
  it('asks for a pass through a beam, with its insulation and what is left free', () => {
    const m = met(line({ d: 0.1 }, [3, -1, 2.6], [3, 1, 2.6], 'cold', { insulation: 0.02 }), building(beam));
    expect(m).toMatchObject([{ kind: 'pass', other: 'b', what: 'beam', opening: { round: true } }]);
    expect(m[0]!.opening!.w).toBeCloseTo(0.19, 9); expect(m[0]!.long).toBeCloseTo(0.2, 6); expect(m[0]!.at).toEqual([3, expect.closeTo(0, 6), 2.6]);
  });
  it('just under the beam it meets nothing, and a hair into it it does', () => {
    expect(met(line({ d: 0.1 }, [3, -1, 2.349], [3, 1, 2.349]), building(beam))).toEqual([]);
    expect(met(line({ d: 0.1 }, [3, -1, 2.355], [3, 1, 2.355]), building(beam)).length).toBe(1);
  });
  it('a pipe along a beam or into a column cannot stay; a riser through a slab is a pass and a pipe within it is not, unless it is a conduit', () => {
    expect(met(line({ d: 0.05 }, [1, 0, 2.6], [5, 0, 2.6]), building(beam))[0]!.kind).toBe('clash');
    expect(met(line({ d: 0.05 }, [-1, 0.2, 1], [1, 0.2, 1]), building(element('c', 'column', [-0.2, 0, 0, 0.2, 0.4, 2.9])))[0]!.kind).toBe('clash');
    expect(met(line({ d: 0.1 }, [2, 2, 1], [2, 2, 4]), building(slab))).toMatchObject([{ kind: 'pass', long: expect.closeTo(0.15, 6) }]);
    expect(met(line({ d: 0.02 }, [1, 1, 2.97], [4, 1, 2.97]), building(slab))[0]!.kind).toBe('clash');
    expect(met(line({ d: 0.02 }, [1, 1, 2.97], [4, 1, 2.97], 'power'), building(slab))[0]!.kind).toBe('inside');
  });
  it('a pipe goes along inside a partition and across it through a pass', () => {
    const wall = element('w', 'wall', [0, 0, 0, 5, 0.1, 2.9], { source: 'architecture' });
    expect(met(line({ d: 0.03 }, [1, 0.05, 1], [4, 0.05, 1]), building(wall))[0]!.kind).toBe('inside');
    expect(met(line({ d: 0.03 }, [1, -1, 1], [1, 1, 1]), building(wall))[0]!.kind).toBe('pass');
  });
  it('two runs in the same place clash unless they are joined', () => {
    const two = (h: number, gas = {}): NetworkData => { const a = line({ d: 0.1 }, [0, 0, 1], [4, 0, 1]), b = line({ d: 0.05 }, [2, -2, h], [2, 2, h], 'gas', gas), own = (k: string) => `g-${k}`; return { systems: [...a.systems, ...b.systems], joints: [...a.joints, ...b.joints.map((q) => ({ ...q, id: own(q.id) }))], runs: [...a.runs, ...b.runs.map((q) => ({ ...q, id: own(q.id), a: own(q.a), b: own(q.b) }))] }; };
    expect(met(two(1.07), building())).toMatchObject([{ kind: 'clash', what: 'run', levelId: 'l0', at: [2, 0, 1] }]);
    expect(met(two(1.08), building())).toEqual([]);
    expect(met(two(1.08, { insulation: 0.01 }), building()).length).toBe(1);
    expect(met(two(1.07, { hidden: true }), building())).toEqual([]);
  });

  /** Points filling the run, asked one by one whether they are in the box: nothing of the product's geometry. */
  const filled = (size: Section, a: Vec3, b: Vec3, box: readonly number[], shrink: number): boolean => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d as Vec3), u = d.map((v) => v / l), h = Math.hypot(u[0]!, u[1]!);
    const s = h < 1e-6 ? [1, 0, 0] : [-u[1]! / h, u[0]! / h, 0], t = [u[1]! * s[2]! - u[2]! * s[1]!, u[2]! * s[0]! - u[0]! * s[2]!, u[0]! * s[1]! - u[1]! * s[0]!];
    const [w, v] = 'd' in size ? [size.d, size.d] : [size.w, size.h], N = 12, L = Math.ceil(l / 0.02);
    for (let i = -N; i <= N; i++) for (let k = -N; k <= N; k++) {
      const x = ((w / 2) * i) / N, y = ((v / 2) * k) / N;
      if ('d' in size && Math.hypot(x, y) > size.d / 2) continue;
      for (let m = 0; m <= L; m++) { const q = [0, 1, 2].map((c) => a[c]! + (d[c]! * m) / L + s[c]! * x + t[c]! * y); if ([0, 1, 2].every((c) => q[c]! > box[c]! + shrink && q[c]! < box[c + 3]! - shrink)) return true; }
    }
    return false;
  };
  const one = (lo: number, hi: number) => fc.double({ min: lo, max: hi, noNaN: true }), point = fc.tuple(one(-2, 2), one(-2, 2), one(0, 3)) as fc.Arbitrary<Vec3>;
  const sizes: fc.Arbitrary<Section> = fc.oneof(one(0.05, 0.4).map((d) => ({ d })), fc.tuple(one(0.1, 0.6), one(0.1, 0.4)).map(([w, h]) => ({ w, h })));
  it('meets a box exactly when points of the run are in it', () => {
    let hits = 0, misses = 0;
    fc.assert(fc.property(sizes, point, point, fc.tuple(one(-1.5, 1), one(-1.5, 1), one(0, 2), one(0.1, 1.5), one(0.1, 1.5), one(0.1, 1)), fc.boolean(), (size, a, q, [x, y, h, dx, dy, dz], riser) => {
      const b: Vec3 = riser ? [a[0], a[1], q[2]] : q;
      fc.pre(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.3 && (riser || Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05));
      const round = (v: Vec3): Vec3 => v.map((k) => Math.round(k * 1e4) / 1e4) as Vec3, box = [x, y, h, x + dx, y + dy, h + dz] as [number, number, number, number, number, number], got = met(line(size, round(a), round(b)), building(element('x', 'column', box))).length > 0;
      if (filled(size, a, b, box, 0.03)) { hits++; expect(got).toBe(true); } else if (!filled(size, a, b, box, -0.03)) { misses++; expect(got).toBe(false); }
    }), { numRuns: 400 });
    expect(hits).toBeGreaterThan(60); expect(misses).toBeGreaterThan(60);
  });
  it('the nearest places of two stretches are no farther than any sampled pair', () => {
    fc.assert(fc.property(point, point, point, point, (a, b, c, d) => {
      fc.pre(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.05 && Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]) > 0.05);
      const mix = (p: Vec3, q: Vec3, k: number) => p.map((v, i) => v + (q[i]! - v) * k), got = nearest(a, b, c, d).d; let best = Infinity;
      for (let i = 0; i <= 40; i++) for (let k = 0; k <= 40; k++) { const p = mix(a, b, i / 40), q = mix(c, d, k / 40); best = Math.min(best, Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!)); }
      expect(got).toBeLessThanOrEqual(best + 1e-6); expect(got).toBeGreaterThan(best - 0.2);
    }), { numRuns: 200 });
  });
  it('a run is as wide as its size says', () => {
    const b = boundsOf(placeNetwork(line({ w: 0.5, h: 0.2 }, [0, 0, 1], [3, 0, 1], 'supply'), levels).runs[0]!.solids)!;
    expect(b.max[1] - b.min[1]).toBeCloseTo(0.5, 9); expect(b.max[2] - b.min[2]).toBeCloseTo(0.2, 9);
  });
});
