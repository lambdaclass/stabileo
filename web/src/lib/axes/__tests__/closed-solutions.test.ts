/** Members whose answer is a formula, laid in any direction with any roll: the answer is the formula's, in that direction. */
import { beforeAll, describe, expect, it } from 'vitest';
import { modelStore, uiStore } from '../../store';
import { initSolver, solveBuckling3D, solveModal3D } from '../../engine/wasm-solver';
import type { AnalysisResults3D, ElementForces3D } from '../../engine/types-3d';
import { massDensities } from '../../engine/dynamics/requests';
import { ENGINE_ALPHA } from '../../engine/thermal-alpha';
import { Rng } from '../../engine/__tests__/helpers/random-models-3d';
import { add, anyRotation, axesOf, dot, on, rotation, scale, solved, type EndForce, type M, type V } from './helpers/structures';

beforeAll(async () => { await initSolver(); });

const E = 200e6, nu = 0.3, G = E / (2 * (1 + nu)), A = 0.02, Iy = 4e-4, Iz = 1.2e-4, J = 5e-5, h = 0.4, b = 0.25, rho = 78.5;

interface Line { ex: V; ey: V; ez: V; at: (x: number, y?: number, z?: number) => V }
type Way = [name: string, turn: (r: Rng) => M, own: 'automatic' | 'stated' | 'rolled'];
const WAYS: Way[] = [
  ['along X', () => rotation([0, 0, 1], 0), 'automatic'],
  ['along −X', () => rotation([0, 0, 1], Math.PI), 'automatic'],
  ['along Y', () => rotation([0, 0, 1], Math.PI / 2), 'automatic'],
  ['vertical, upwards', () => rotation([0, 1, 0], -Math.PI / 2), 'automatic'],
  ['vertical, downwards', () => rotation([0, 1, 0], Math.PI / 2), 'automatic'],
  ['almost vertical', () => rotation([0.02, 1, 0], -Math.PI / 2 + 0.01), 'automatic'],
  ['skew', anyRotation, 'automatic'],
  ['skew, its own y stated', anyRotation, 'stated'],
  ['skew and rolled', anyRotation, 'rolled'],
];

let steel = 0, section = 0;

/** A line of members from a point, `cuts` pieces long, all with the same axes. */
function line(r: Rng, [, turn, own]: Way, L: number, cuts: number): Line & { nodes: number[]; members: number[] } {
  modelStore.clear();
  uiStore.analysisMode = 'pro';
  steel = modelStore.addMaterial({ name: 'S', e: E / 1000, nu, rho } as never);
  section = modelStore.addSection({ name: 'plain', a: A, iy: Iy, iz: Iz, j: J, h, b } as never);
  const Q = turn(r), o: V = [r.uni(-5, 5), r.uni(-5, 5), r.uni(-5, 5)], ex = on(Q, [1, 0, 0]);
  const nodes = Array.from({ length: cuts + 1 }, (_, k) => modelStore.addNode(...add(o, ex, (L * k) / cuts)));
  const y = on(Q, [r.uni(-1, 1), 1, r.uni(-1, 1)]), roll = r.uni(-180, 180);
  const members = nodes.slice(1).map((n, k) => {
    const id = modelStore.addElement(nodes[k]!, n, 'frame');
    modelStore.updateElement(id, { materialId: steel, sectionId: section, ...(own === 'stated' ? { localYx: y[0], localYy: y[1], localYz: y[2] } : own === 'rolled' ? { rollAngle: roll } : {}) } as never);
    return id;
  });
  const axes = axesOf(modelStore.elements.get(members[0]!)!);
  return { ...axes, nodes, members, at: (x, yy = 0, z = 0) => add(add(scale(axes.ex, x), axes.ey, yy), axes.ez, z) };
}

const answer = (): AnalysisResults3D => { const r = solved(); if (typeof r === 'string') throw new Error(r); return r; };
const own = (l: Line, v: V): V => [dot(l.ex, v), dot(l.ey, v), dot(l.ez, v)];
const moved = (r: AnalysisResults3D, l: Line, node: number) => { const d = r.displacements.find((x) => x.nodeId === node)!; return { u: own(l, [d.ux, d.uy, d.uz]), turn: own(l, [d.rx, d.ry, d.rz]) }; };
const forcesOf = (r: AnalysisResults3D, id: number) => r.elementForces.find((f) => f.elementId === id)!;
function near(got: readonly number[], want: readonly number[], size: number, what: string): void {
  got.forEach((g, k) => expect(Math.abs(g - want[k]!), `${what} [${k}]: ${g} for ${want[k]}`).toBeLessThan(1e-7 * size));
}
function ends(f: ElementForces3D, want: Partial<Record<EndForce, number>>, size: number, what: string): void {
  for (const [k, v] of Object.entries(want)) expect(Math.abs(f[k as EndForce] - v), `${what} ${k}: ${f[k as EndForce]} for ${v}`).toBeLessThan(1e-7 * size);
}

describe.each(WAYS)('%s', (...way) => {
  const each = (run: (r: Rng, L: number, what: string) => void) => { for (let seed = 1; seed <= 6; seed++) { const r = new Rng(seed * 7919 + way[0].length); run(r, r.uni(1.2, 9), `${way[0]}, seed ${seed}`); } };

  it('a cantilever with a force and a couple at its tip', () => each((r, L, what) => {
    const l = line(r, way, L, 1), [N, Vy, Vz, T, My, Mz] = Array.from({ length: 6 }, () => r.uni(-40, 40)) as [number, number, number, number, number, number];
    modelStore.addSupport(l.nodes[0]!, 'fixed3d');
    modelStore.addNodalLoad3D(l.nodes[1]!, ...l.at(N, Vy, Vz), ...l.at(T, My, Mz), 1);
    const res = answer(), { u, turn } = moved(res, l, l.nodes[1]!);
    const w: V = [(N * L) / (E * A), (Vy * L ** 3) / (3 * E * Iz) + (Mz * L ** 2) / (2 * E * Iz), (Vz * L ** 3) / (3 * E * Iy) - (My * L ** 2) / (2 * E * Iy)];
    const t: V = [(T * L) / (G * J), -(Vz * L ** 2) / (2 * E * Iy) + (My * L) / (E * Iy), (Vy * L ** 2) / (2 * E * Iz) + (Mz * L) / (E * Iz)];
    near(u, w, Math.hypot(...w), `${what} displacement`);
    near(turn, t, Math.hypot(...t), `${what} rotation`);
    ends(forcesOf(res, l.members[0]!), {
      nStart: N, nEnd: N, vyStart: -Vy, vyEnd: -Vy, vzStart: -Vz, vzEnd: -Vz, mxStart: -T, mxEnd: -T,
      myStart: Vz * L - My, myEnd: -My, mzStart: -Vy * L - Mz, mzEnd: -Mz,
    }, 40 * Math.max(1, L), what);
  }));

  it('a beam built in at both ends under a uniform load', () => each((r, L, what) => {
    const l = line(r, way, L, 2), q: V = [r.uni(-20, 20), r.uni(-20, 20), r.uni(-20, 20)], global = r.chance(0.5), g = global ? l.at(...q) : q;
    for (const n of [l.nodes[0]!, l.nodes[2]!]) modelStore.addSupport(n, 'fixed3d');
    for (const m of l.members) modelStore.addDistributedLoad3D(m, g[1], g[1], g[2], g[2], undefined, undefined, 1, { frame: global ? 'global' : 'local', qXI: g[0], qXJ: g[0] });
    const res = answer(), w: V = [(q[0] * L ** 2) / (8 * E * A), (q[1] * L ** 4) / (384 * E * Iz), (q[2] * L ** 4) / (384 * E * Iy)];
    near(moved(res, l, l.nodes[1]!).u, w, Math.hypot(...w), `${what} middle`);
    ends(forcesOf(res, l.members[0]!), {
      nStart: (q[0] * L) / 2, nEnd: 0, vyStart: -(q[1] * L) / 2, vyEnd: 0, vzStart: -(q[2] * L) / 2, vzEnd: 0,
      myStart: (q[2] * L ** 2) / 12, myEnd: -(q[2] * L ** 2) / 24, mzStart: -(q[1] * L ** 2) / 12, mzEnd: (q[1] * L ** 2) / 24,
    }, 20 * L * Math.max(1, L), what);
  }));

  it('a simply supported beam under a uniform load', () => each((r, L, what) => {
    const l = line(r, way, L, 2), qy = r.uni(-20, 20), qz = r.uni(-20, 20);
    for (const n of [l.nodes[0]!, l.nodes[2]!]) modelStore.addSupport(n, 'fixed3d');
    modelStore.updateElement(l.members[0]!, { releaseI: { my: true, mz: true, t: false } } as never);
    modelStore.updateElement(l.members[1]!, { releaseJ: { my: true, mz: true, t: false } } as never);
    for (const m of l.members) modelStore.addDistributedLoad3D(m, qy, qy, qz, qz, undefined, undefined, 1);
    const res = answer(), w: V = [0, (5 * qy * L ** 4) / (384 * E * Iz), (5 * qz * L ** 4) / (384 * E * Iy)];
    near(moved(res, l, l.nodes[1]!).u, w, Math.hypot(...w), `${what} middle`);
    ends(forcesOf(res, l.members[0]!), { myStart: 0, mzStart: 0, myEnd: -(qz * L ** 2) / 8, mzEnd: (qy * L ** 2) / 8, vyStart: -(qy * L) / 2, vzStart: -(qz * L) / 2 }, 20 * L * Math.max(1, L), what);
  }));

  it('a propped beam under a load that dies out at the prop', () => each((r, L, what) => {
    const l = line(r, way, L, 1), qy = r.uni(-20, 20), qz = r.uni(-20, 20);
    for (const n of l.nodes) modelStore.addSupport(n, 'fixed3d');
    modelStore.updateElement(l.members[0]!, { releaseJ: { my: true, mz: true, t: false } } as never);
    modelStore.addDistributedLoad3D(l.members[0]!, qy, 0, qz, 0, undefined, undefined, 1);
    ends(forcesOf(answer(), l.members[0]!), {
      vyStart: (-2 * qy * L) / 5, vzStart: (-2 * qz * L) / 5, vyEnd: (qy * L) / 10, vzEnd: (qz * L) / 10,
      myStart: (qz * L ** 2) / 15, mzStart: -(qy * L ** 2) / 15, myEnd: 0, mzEnd: 0,
    }, 20 * L * Math.max(1, L), what);
  }));

  it('a cantilever warmed, and warmer on one face than on the other', () => each((r, L, what) => {
    const l = line(r, way, L, 1), T = r.uni(-30, 30), gz = r.uni(-25, 25), gy = r.uni(-25, 25), a = ENGINE_ALPHA;
    modelStore.addSupport(l.nodes[0]!, 'fixed3d');
    modelStore.addThermalLoad(l.members[0]!, T, gz, 1, { dtGradientY: gy });
    const w: V = [a * T * L, (a * gy * L ** 2) / (2 * b), (a * gz * L ** 2) / (2 * h)];
    near(moved(answer(), l, l.nodes[1]!).u, w, Math.hypot(...w), `${what} tip`);
    modelStore.addSupport(l.nodes[1]!, 'fixed3d');
    const f = forcesOf(answer(), l.members[0]!), size = E * A * a * 30;
    ends(f, { nStart: -E * A * a * T, nEnd: -E * A * a * T }, size, what);
    ends(f, { myStart: -(E * Iy * a * gz) / h, myEnd: -(E * Iy * a * gz) / h, mzStart: (E * Iz * a * gy) / b, mzEnd: (E * Iz * a * gy) / b }, size, what);
  }));

  it('its first frequency and its critical load', () => each((r, L, what) => {
    const l = line(r, way, L, 8);
    modelStore.addSupport(l.nodes[0]!, 'fixed3d');
    modelStore.addNodalLoad3D(l.nodes[8]!, ...l.at(-1), 0, 0, 0, 1);
    const input = modelStore.buildSolverInput3D(false, false)!, weak = Math.min(Iy, Iz);
    const first = (solveModal3D(input, massDensities(modelStore.materials), 2) as { modes: Array<{ frequency: number }> }).modes.map((m) => m.frequency);
    const g = 9.80665, f = (I: number) => (1.8751040687 ** 2 / (2 * Math.PI * L ** 2)) * Math.sqrt((E * I * g) / (rho * A));
    expect(Math.abs(first[0]! / f(weak) - 1), `${what} frequency ${first[0]} for ${f(weak)}`).toBeLessThan(2e-3);
    const critical = (solveBuckling3D(input, 2) as { modes: Array<{ loadFactor: number }> }).modes[0]!.loadFactor;
    expect(critical / ((Math.PI ** 2 * E * weak) / (4 * L ** 2)), `${what} critical load`).toBeCloseTo(1, 4);
  }));
});

describe('a right-angled bend loaded out of its plane', () => {
  it('bends and twists as the formula says, in any direction', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = new Rng(seed * 31 + 5), l = line(r, WAYS[6]!, r.uni(1, 5), 1), la = r.uni(1, 5), P = r.uni(-30, 30), lb = axesOf(modelStore.elements.get(l.members[0]!)!).L;
      const tip = modelStore.addNode(...add(((n) => [n.x, n.y, n.z!] as V)(modelStore.nodes.get(l.nodes[1]!)!), l.ey, la)), arm = modelStore.addElement(l.nodes[1]!, tip, 'frame');
      modelStore.updateElement(arm, { materialId: steel, sectionId: section, localYx: -l.ex[0], localYy: -l.ex[1], localYz: -l.ex[2] } as never);
      modelStore.addSupport(l.nodes[0]!, 'fixed3d');
      modelStore.addNodalLoad3D(tip, ...l.at(0, 0, P), 0, 0, 0, 1);
      const w = P * (la ** 3 / (3 * E * Iy) + lb ** 3 / (3 * E * Iy) + (la ** 2 * lb) / (G * J));
      near(moved(answer(), l, tip).u, [0, 0, w], Math.abs(w), `seed ${seed}`);
      const root = forcesOf(answer(), l.members[0]!);
      ends(root, { mxStart: -P * la, mxEnd: -P * la, myStart: P * lb, myEnd: 0, vzStart: -P }, Math.abs(P) * (la + lb), `seed ${seed}`);
    }
  });
});
