/**
 * Loads given by their distances between nodes, on members with rigid ends: what reaches the member
 * and its nodes is statically the load entered, and the analysis takes it. Before, a floor's share on
 * a 6 m beam with 0.5 m at each end was one from 0 to 6 on 5 m, which the analysis refused, and one
 * over part of it stood 0.5 m along.
 */
import fc from 'fast-check';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadsFromNodes, rigidEndsOf } from '../rigid-end-loads';
import { memberFrame3D, distributedGlobalEnds, type Vec3 } from '../member-loads';
import { pointGlobal } from '../member-point-loads';
import { modelStore, type Load } from '../../store/model.svelte';
import '../../store/index';
import { addFloorLoadDef } from '../../store/defined-loads';
import { expandDefinition, type DefinitionModel } from '../../model/loads/floor-definitions';
import { initSolver } from '../wasm-solver';
import { validateAndSolve3D } from '../solver-service';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); });

const plus = (p: Vec3, q: Vec3, k = 1): Vec3 => [p[0] + k * q[0], p[1] + k * q[1], p[2] + k * q[2]];
const cross = (p: Vec3, q: Vec3): Vec3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const real = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const GAUSS = [[-Math.sqrt(0.6), 5 / 9], [0, 8 / 9], [Math.sqrt(0.6), 5 / 9]] as const;

/** Force and moment about the origin of loads measured from `start` along the member. */
function resultant(loads: readonly Load[], start: Vec3, L: number): { F: Vec3; M: Vec3 } {
  let F: Vec3 = [0, 0, 0], M: Vec3 = [0, 0, 0];
  const put = (at: Vec3, f: Vec3, m: Vec3 = [0, 0, 0]) => { F = plus(F, f); M = plus(plus(M, m), cross(at, f)); };
  for (const l of loads) {
    if (l.type === 'nodal3d') {
      const n = modelStore.model.nodes.get(l.data.nodeId)!;
      put([n.x, n.y, n.z ?? 0], [l.data.fx, l.data.fy, l.data.fz], [l.data.mx, l.data.my, l.data.mz]);
      continue;
    }
    const e = modelStore.model.elements.get((l.data as { elementId: number }).elementId)!, ax = { ...memberFrame3D(modelStore.model, e as never)!.ax, L };
    if (l.type === 'pointOnElement3d') { const { F: f, M: m } = pointGlobal(l.data, ax); put(plus(start, ax.ex, l.data.a), f, m); continue; }
    if (l.type !== 'distributed3d') throw new Error(l.type);
    const { gI, gJ, a, b } = distributedGlobalEnds(l.data, ax);
    for (const [x, w] of GAUSS) { const t = (1 + x) / 2; put(plus(start, ax.ex, a + (b - a) * t), plus([0, 0, 0], plus(gI, plus(gJ, gI, -1), t), w * (b - a) / 2)); }
  }
  return { F, M };
}
const near = (a: { F: Vec3; M: Vec3 }, b: { F: Vec3; M: Vec3 }, tol = 1e-8) => {
  for (const k of [0, 1, 2]) { expect(Math.abs(a.F[k]! - b.F[k]!)).toBeLessThan(tol); expect(Math.abs(a.M[k]! - b.M[k]!)).toBeLessThan(tol); }
};

/** A beam of `span` m along x at 3 m up, its rigid ends `ei` and `ej` long, on supports that hold it. */
function beam(span = 6, ei = 0.5, ej = 0.5) {
  const i = modelStore.addNode(0, 0, 3), j = modelStore.addNode(span, 0, 3), id = modelStore.addElement(i, j, 'frame');
  modelStore.updateElement(id, { offset: { frame: 'local', i: { x: ei, y: 0, z: 0 }, j: { x: -ej, y: 0, z: 0 } } });
  modelStore.addSupport(i, 'fixed3d'); modelStore.addSupport(j, 'fixed3d');
  return { i, j, id };
}
const line = (elementId: number, q: number, rest: object = {}): Load => ({ type: 'distributed3d', data: { id: 0, elementId, frame: 'global', qYI: 0, qYJ: 0, qZI: -q, qZJ: -q, caseId: 1, ...rest } } as Load);

describe('a load given between nodes, on a member with rigid ends', () => {
  it('over the whole of it: 10 kN/m on the 5 m that bend, and 5 kN with 1.25 kNm at each node', () => {
    const { i, j, id } = beam(), out = loadsFromNodes(modelStore.model, line(id, 10), false);
    expect(out).toHaveLength(3);
    expect(out[0]!.data).toMatchObject({ elementId: id, qZI: -10, qZJ: -10 });
    expect(out[0]!.data).not.toHaveProperty('a');
    expect(out[0]!.data).not.toHaveProperty('b');
    for (const [n, node, my] of [[1, i, 1.25], [2, j, -1.25]] as const) {
      const d = out[n]!.data as unknown as Record<string, number>;
      expect(d).toMatchObject({ nodeId: node, carrier: id, caseId: 1 });
      expect(d.fz).toBeCloseTo(-5, 12); expect(d.my).toBeCloseTo(my, 12);
      expect(Math.hypot(d.fx!, d.fy!, d.mx!, d.mz!)).toBeLessThan(1e-12);
    }
  });

  it('over half of it: its stretch is measured from where the member bends', () => {
    const { i, id } = beam(), out = loadsFromNodes(modelStore.model, line(id, 10, { a: 0, b: 3 }), false);
    expect(out).toHaveLength(2);
    expect(out[0]!.data).toMatchObject({ elementId: id, b: 2.5 });
    expect(out[1]!.data).toMatchObject({ nodeId: i });
  });

  it('a triangle keeps the value it has at each point', () => {
    const { id } = beam(), out = loadsFromNodes(modelStore.model, line(id, 0, { qZJ: -12 }), false);
    expect((out[0]!.data as { qZI: number }).qZI).toBeCloseTo(-1, 12);
    expect((out[0]!.data as { qZJ: number }).qZJ).toBeCloseTo(-11, 12);
  });

  it('wholly on a rigid end: the node takes it all', () => {
    const { j, id } = beam(6, 0, 1), out = loadsFromNodes(modelStore.model, line(id, 10, { a: 5.2, b: 5.8 }), false);
    expect(out).toHaveLength(1);
    const d = out[0]!.data as unknown as Record<string, number>;
    expect(d.nodeId).toBe(j); expect(d.fz).toBeCloseTo(-6, 12); expect(d.my).toBeCloseTo(-3, 12);
  });

  it('a concentrated one: along the member, or at the node with its moment', () => {
    const { i, id } = beam();
    const P = (a: number): Load => ({ type: 'pointOnElement3d', data: { id: 0, elementId: id, a, px: 0, py: 0, pz: -20, frame: 'global', caseId: 2, vehicleAxle: true } } as Load);
    expect(loadsFromNodes(modelStore.model, P(2), false)).toEqual([{ type: 'pointOnElement3d', data: { ...P(2).data, a: 1.5 } }]);
    const [n] = loadsFromNodes(modelStore.model, P(0.2), false), d = n!.data as unknown as Record<string, number>;
    expect(n!.type).toBe('nodal3d'); expect(d.nodeId).toBe(i); expect(d.fz).toBe(-20); expect(d.my).toBeCloseTo(4, 12); expect(d.caseId).toBe(2);
  });

  it('a member without rigid ends, or set off across its axis, keeps its load as it is', () => {
    const { id } = beam(), load = line(id, 10, { a: 1, b: 4 });
    for (const offset of [undefined, { frame: 'global' as const, i: { x: 0, y: 0, z: -0.3 }, j: { x: 0, y: 0, z: -0.3 } }]) {
      modelStore.updateElement(id, { offset });
      expect(loadsFromNodes(modelStore.model, load, false)[0]).toBe(load);
    }
  });

  it('whatever its direction, its rigid ends and the load: the same force and moment', () => {
    const v = fc.tuple(real(-5, 5), real(-5, 5), real(-5, 5)), q = fc.tuple(real(-20, 20), real(-20, 20), real(-20, 20));
    fc.assert(fc.property(v, v, real(-0.15, 0.4), real(-0.15, 0.4), real(-90, 90), fc.constantFrom('global' as const, 'local' as const, 'projected' as const), q, q, real(0, 1), real(0, 1), fc.boolean(), (p0, p1, fi, fj, roll, frame, q0, q1, s0, s1, point) => {
      const L0 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
      fc.pre(L0 > 0.5);
      modelStore.clear();
      const i = modelStore.addNode(...p0), j = modelStore.addNode(...p1), id = modelStore.addElement(i, j, 'frame');
      modelStore.updateElement(id, { rollAngle: roll, offset: { frame: 'local', i: { x: fi * L0, y: 0, z: 0 }, j: { x: -fj * L0, y: 0, z: 0 } } });
      const a = Math.min(s0, s1) * L0, b = Math.max(s0, s1) * L0;
      const load = (point
        ? { type: 'pointOnElement3d', data: { id: 0, elementId: id, a, px: q0[0], py: q0[1], pz: q0[2], mx: q1[0], my: q1[1], mz: q1[2], frame: frame === 'projected' ? 'global' : frame } }
        : { type: 'distributed3d', data: { id: 0, elementId: id, frame, qXI: q0[0], qYI: q0[1], qZI: q0[2], qXJ: q1[0], qYJ: q1[1], qZJ: q1[2], a, b } }) as Load;
      const r = rigidEndsOf(modelStore.model, modelStore.model.elements.get(id)! as never), out = loadsFromNodes(modelStore.model, load, false);
      const from = r ? r.from : 0, L = r ? r.to - r.from : L0;
      near(resultant([load], p0, L0), resultant(out, plus(p0, [(p1[0] - p0[0]) / L0, (p1[1] - p0[1]) / L0, (p1[2] - p0[2]) / L0], from), L));
      for (const l of out) if (l.type === 'distributed3d') { expect(l.data.a ?? 0).toBeGreaterThanOrEqual(0); expect(l.data.b ?? L).toBeLessThanOrEqual(L + 1e-9); }
    }), { numRuns: 300 });
  });
});

const reactions = () => {
  const out = validateAndSolve3D(modelStore.model, false);
  if (typeof out === 'string' || !out) throw new Error(String(out));
  return out.reactions;
};

describe('a floor on beams with rigid ends', () => {
  /** An 8 × 6 m bay whose beams have 0.3 m of rigid end, on four fixed corners. */
  function bay(rigid: boolean) {
    modelStore.clear();
    const n = [[0, 0], [8, 0], [8, 6], [0, 6]].map(([x, y]) => modelStore.addNode(x!, y!, 3));
    n.forEach((a, k) => {
      const id = modelStore.addElement(a, n[(k + 1) % 4]!, 'frame');
      if (rigid) modelStore.updateElement(id, { offset: { frame: 'local', i: { x: 0.3, y: 0, z: 0 }, j: { x: -0.3, y: 0, z: 0 } } });
    });
    for (const a of n) modelStore.addSupport(a, 'fixed3d');
    return modelStore.addLoadCase('L', 'L');
  }

  it.each(['twoWay', 'oneWay'] as const)('is analysed %s and every corner takes its quarter', (distribution) => {
    const caseId = bay(true);
    const added = addFloorLoadDef('floor', { caseId, q: 2, target: { by: 'level', z: 3 }, distribution, ...(distribution === 'oneWay' ? { spanAxis: 'x' as const } : {}) });
    expect(added).toBeTruthy();
    const r = reactions();
    expect(r).toHaveLength(4);
    for (const one of r) expect(one.fz).toBeCloseTo(2 * 48 / 4, 6);
  });

  it('bends its beams less than the same floor on beams without them, by what the rigid ends take', () => {
    const at = (rigid: boolean) => {
      const caseId = bay(rigid);
      addFloorLoadDef('floor', { caseId, q: 2, target: { by: 'level', z: 3 }, distribution: 'oneWay', spanAxis: 'x' });
      const out = validateAndSolve3D(modelStore.model, false);
      if (typeof out === 'string' || !out) throw new Error(String(out));
      const e = [...out.elementForces].reduce((w, f) => (Math.abs(f.myStart) > Math.abs(w.myStart) ? f : w));
      return { L: e.length, m: Math.abs(e.myStart) };
    };
    const plain = at(false), stiff = at(true);
    expect(stiff.L).toBeCloseTo(plain.L - 0.6, 9);
    expect(stiff.m / plain.m).toBeCloseTo((stiff.L / plain.L) ** 2, 6);
  });

  it('expands to the same total with and without them', () => {
    const total = (rigid: boolean) => {
      const caseId = bay(rigid), e = expandDefinition(modelStore.model as unknown as DefinitionModel, { caseId, q: 2, target: { by: 'level', z: 3 }, distribution: 'twoWay' }, {}, 1, { leftHand: false });
      return e.loads.reduce((s, l) => s + (l.type === 'nodal3d' ? l.data.fz : l.type === 'distributed3d' ? (l.data.qZI + l.data.qZJ) / 2 * ((l.data.b ?? memberFrame3D(modelStore.model, modelStore.model.elements.get(l.data.elementId)! as never)!.ax.L) - (l.data.a ?? 0)) : 0), 0);
    };
    expect(total(true)).toBeCloseTo(-96, 9);
    expect(total(false)).toBeCloseTo(-96, 9);
  });
});
