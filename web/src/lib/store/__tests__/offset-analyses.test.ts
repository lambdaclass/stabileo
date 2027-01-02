/**
 * The advanced analyses of a model with declared offsets, against the same structure modelled
 * node by node with its rigid arms, and against the closed form of an eccentric strut.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../index';
import { initSolver, solveBuckling3D, solveModal3D, solvePDelta3D } from '../../engine/wasm-solver';
import { centerlineInput, meshedAnalysisInput, meshedDynamicInput } from '../dynamic-input';
import { onMembers } from '../../engine/eigen-mesh';
import { pdeltaOnModelNodes } from '../../engine/member-offsets';
import type { AnalysisResults3D } from '../../engine/types-3d';

type V = { x: number; y: number; z: number };
beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false; });

const pdelta = () => {
  const input = centerlineInput({ offsets: true });
  const r = solvePDelta3D(input, 60, 1e-9) as unknown as { converged: boolean; results: AnalysisResults3D; linearResults: AnalysisResults3D };
  expect(r.converged).toBe(true);
  return pdeltaOnModelNodes(r, input, modelStore.nodes);
};
const ids = (r: { displacements: Array<{ nodeId: number }> }) => r.displacements.map((d) => d.nodeId).sort((a, b) => a - b);

/** A strut pinned at both ends whose axis runs at `e` from the line of its nodes. */
function strut(e: V, pieces = 8, P = 200) {
  const L = 4, nodes = Array.from({ length: pieces + 1 }, (_, k) => modelStore.addNode(0, 0, (L * k) / pieces));
  const members = nodes.slice(1).map((n, k) => modelStore.addElement(nodes[k]!, n, 'frame'));
  for (const m of members) modelStore.setElementOffset(m, { frame: 'global', i: e, j: e });
  modelStore.addSupport(nodes[0]!, 'pinned3d');
  modelStore.addSupport(nodes[pieces]!, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: true } });
  modelStore.addNodalLoad3D(nodes[pieces]!, 0, 0, -P, 0, 0, 0);
  return { L, P, nodes, members, mid: nodes[pieces / 2]! };
}

describe('an eccentric strut', () => {
  it('bends under P-Delta as the secant formula says', () => {
    const e = 0.15, s = strut({ x: e, y: 0, z: 0 });
    const input = centerlineInput({ offsets: true });
    const sec = [...input.sections.values()][0]!, mat = [...input.materials.values()][0]!;
    const r = pdelta();
    const f = r.results.elementForces.find((x) => x.elementId === s.members[3])!;
    const bend = Math.max(Math.abs(f.myEnd), Math.abs(f.mzEnd));
    const stiff = [sec.iy!, sec.iz].map((i) => s.P * e / Math.cos(Math.sqrt(s.P / (mat.e * 1000 * i)) * s.L / 2));
    expect(Math.min(...stiff.map((m) => Math.abs(bend / m - 1)))).toBeLessThan(2e-3);
    expect(ids(r.results)).toEqual([...modelStore.nodes.keys()].sort((a, b) => a - b));
    expect(ids(r.linearResults)).toEqual(ids(r.results));
  });
});

const DROP: V = { x: 0, y: 0.1, z: -0.3 }, SIDE: V = { x: 0.12, y: -0.08, z: 0 };
type Built = { nodes: number[]; beams: number[]; columns: number[] };

/** A two-bay frame whose beams hang under their nodes and whose middle column stands aside of them: with the app's offsets, or node by node with its arms. */
function frame(how: 'offsets' | 'arms', o: { across?: number } = {}): Built {
  const foot = [0, 5, 9].map((x) => modelStore.addNode(x, 0, 0)), top = [0, 5, 9].map((x) => modelStore.addNode(x, 0, 3.5));
  const out: Built = { nodes: [...foot, ...top], beams: [], columns: [] };
  const member = (i: number, j: number, off: V | null) => {
    if (!off || how === 'offsets') {
      const id = modelStore.addElement(i, j, 'frame');
      if (off) modelStore.setElementOffset(id, { frame: 'global', i: off, j: off });
      return id;
    }
    const ends = [i, j].map((n) => {
      const at = modelStore.nodes.get(n)!;
      const end = modelStore.addNode(at.x + off.x, at.y + off.y, (at.z ?? 0) + off.z);
      modelStore.addConstraint({ type: 'eccentricConnection', masterNode: n, slaveNode: end, offsetX: off.x, offsetY: off.y, offsetZ: off.z, releases: [false, false, false, false, false, false] } as never);
      return end;
    });
    return modelStore.addElement(ends[0]!, ends[1]!, 'frame');
  };
  foot.forEach((n, k) => out.columns.push(member(n, top[k]!, k === 1 ? SIDE : null)));
  out.beams.push(member(top[0]!, top[1]!, DROP), member(top[1]!, top[2]!, DROP));
  foot.forEach((n) => modelStore.addSupport(n, 'fixed3d'));
  const dead = modelStore.model.loadCases[0]!.id;
  for (const b of out.beams) modelStore.addDistributedLoad3D(b, 0, 0, -30, -30, undefined, undefined, dead);
  top.forEach((n) => modelStore.addNodalLoad3D(n, 15, o.across ?? 6, -400, 0, 0, 0, dead));
  return out;
}

/** Runs `read` on both models and hands both answers over. */
function both<T>(read: (b: Built) => T, o?: { across?: number }): { offsets: T; arms: T } {
  const offsets = read(frame('offsets', o));
  modelStore.clear();
  return { offsets, arms: read(frame('arms', o)) };
}
const close = (a: number, b: number, tol: number, scale = Math.abs(b)) => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(tol * scale);

describe('a frame with offsets, against the same frame with its arms drawn', () => {
  it('buckles at the same loads, and its modes name no node that is not the model\'s', () => {
    const run = (b: Built) => {
      const meshed = meshedAnalysisInput();
      const r = onMembers(solveBuckling3D(meshed.input, 3) as never, meshed.sub) as unknown as { modes: Array<{ loadFactor: number; displacements: Array<{ nodeId: number }> }>; elementData: Array<{ elementId: number; length: number }> };
      return { factors: r.modes.map((m) => m.loadFactor), nodes: ids(r.modes[0]!), all: [...modelStore.nodes.keys()].sort((x, y) => x - y), lengths: [...b.columns, ...b.beams].map((id) => r.elementData.find((d) => d.elementId === id)?.length) };
    };
    const { offsets, arms } = both(run);
    offsets.factors.forEach((f, k) => close(f, arms.factors[k]!, 1e-8));
    expect(offsets.nodes).toEqual(offsets.all);
    expect(offsets.lengths).toEqual(arms.lengths);
  });

  it('has the same frequencies and the same participating mass', () => {
    const run = () => {
      const { input, densities, sub } = meshedDynamicInput();
      const r = onMembers(solveModal3D(input, densities, 8) as never, sub) as unknown as { modes: Array<{ frequency: number; massRatioX: number; massRatioY: number; displacements: Array<{ nodeId: number }> }>; totalMass: number };
      return { f: r.modes.map((m) => m.frequency), x: r.modes.map((m) => m.massRatioX), y: r.modes.map((m) => m.massRatioY), mass: r.totalMass, nodes: ids(r.modes[0]!), all: [...modelStore.nodes.keys()].sort((a, b) => a - b) };
    };
    const { offsets, arms } = both(run);
    offsets.f.forEach((f, k) => close(f, arms.f[k]!, 1e-7));
    offsets.x.forEach((v, k) => close(v, arms.x[k]!, 1e-6, 1));
    offsets.y.forEach((v, k) => close(v, arms.y[k]!, 1e-6, 1));
    close(offsets.mass, arms.mass, 1e-12);
    expect(offsets.nodes).toEqual(offsets.all);
  });

  it('takes the same forces under P-Delta', () => {
    const run = (b: Built) => {
      const r = pdelta().results;
      return { nodes: ids(r), ends: [...b.columns, ...b.beams].flatMap((id) => { const f = r.elementForces.find((x) => x.elementId === id)!; return [f.nStart, f.vyStart, f.vzStart, f.mxStart, f.myStart, f.mzStart, f.myEnd, f.mzEnd]; }), feet: b.nodes.slice(0, 3).flatMap((n) => { const s = r.reactions.find((x) => x.nodeId === n)!; return [s.fx, s.fy, s.fz, s.mx, s.my, s.mz]; }), tops: b.nodes.slice(3).flatMap((n) => { const d = r.displacements.find((x) => x.nodeId === n)!; return [d.ux, d.uy, d.uz]; }) };
    };
    const { offsets, arms } = both(run);
    offsets.ends.forEach((v, k) => close(v, arms.ends[k]!, 1e-7, 100));
    offsets.feet.forEach((v, k) => close(v, arms.feet[k]!, 1e-7, 100));
    offsets.tops.forEach((v, k) => close(v, arms.tops[k]!, 1e-7, 1e-2));
    expect(offsets.nodes).toHaveLength(6);
  });

  it('keeps the section of a member turned as its joints say, when its two offsets differ', () => {
    const turned = (i: V, j: V) => {
      modelStore.clear();
      const foot = modelStore.addNode(0, 0, 0), head = modelStore.addNode(0, 0, 3);
      const m = modelStore.addElement(foot, head, 'frame');
      modelStore.setElementOffset(m, { frame: 'global', i, j });
      modelStore.addSupport(foot, 'fixed3d');
      modelStore.addNodalLoad3D(head, 0, 0, -100, 0, 0, 0);
      return (solveBuckling3D(meshedAnalysisInput().input, 1) as unknown as { modes: Array<{ loadFactor: number }> }).modes[0]!.loadFactor;
    };
    const plumb = turned({ x: 0, y: 0.1, z: 0 }, { x: 0, y: 0.1, z: 0 });
    close(turned({ x: 0, y: 0.1, z: 0 }, { x: 0, y: 0.1001, z: 0 }), plumb, 1e-2);
  });

  it('differs from the centred frame it used to be refused for', () => {
    const b = frame('offsets');
    const meshed = meshedAnalysisInput();
    const withThem = (solveBuckling3D(meshed.input, 1) as unknown as { modes: Array<{ loadFactor: number }> }).modes[0]!.loadFactor;
    for (const id of [...b.columns, ...b.beams]) modelStore.setElementOffset(id, null);
    const centred = (solveBuckling3D(meshedAnalysisInput().input, 1) as unknown as { modes: Array<{ loadFactor: number }> }).modes[0]!.loadFactor;
    expect(Math.abs(withThem / centred - 1)).toBeGreaterThan(1e-3);
  });
});
