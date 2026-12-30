/** A member cut anywhere is in balance with what its diagrams read there, and each moment is drawn on the side in tension. */
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { modelStore } from '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { computeDiagram3D, getDiagramLocalDirection, prepareDiagramEvaluator3D, type Diagram3DKind } from '../../engine/diagrams-3d';
import { computeLocalAxes3D } from '../../engine/local-axes-3d';
import { computeDiagramDisplayDirection, createDiagramGroup3D } from '../../three/diagram-render-3d';
import type { DistributedLoad3D, Element, PointLoadOnElement3D } from '../../store/model.svelte';
import type { ElementForces3D } from '../../engine/types-3d';
import { FAMILIES, Rng } from '../../engine/__tests__/helpers/random-models-3d';
import { add, anyRotation, axesOf, cross, dot, endsOf, lineOf, loadMembers, norm, on, scale, solved, structure, type Pull, type V } from './helpers/structures';

beforeAll(async () => { await initSolver(); });

const KINDS: readonly Diagram3DKind[] = ['axial', 'shearY', 'shearZ', 'torsion', 'momentY', 'momentZ'];

/** What the loads between a member's start and `x` pull on it. */
function pullsBefore(e: Element, x: number): Pull[] {
  const { a, ex, ey, ez, L } = lineOf(e), out: Pull[] = [];
  const own = (v: V): V => add(add(scale(ex, v[0]), ey, v[1]), ez, v[2]);
  const as = (frame: string | undefined, v: V): V => (frame === 'global' ? v : frame === 'projected' ? [v[0] * Math.hypot(ex[1], ex[2]), v[1] * Math.hypot(ex[0], ex[2]), v[2] * Math.hypot(ex[0], ex[1])] : own(v));
  for (const l of modelStore.loads) {
    const d = l.data as DistributedLoad3D & PointLoadOnElement3D;
    if (d.elementId !== e.id) continue;
    if (l.type === 'pointOnElement3d' && d.a < x) out.push({ at: add(a, ex, d.a), f: as(d.frame, [d.px ?? 0, d.py, d.pz]), m: as(d.frame, [d.mx ?? 0, d.my ?? 0, d.mz ?? 0]) });
    if (l.type === 'distributed3d') {
      const from = d.a ?? 0, to = d.b ?? L, end = Math.min(x, to);
      if (end <= from) continue;
      const I: V = [d.qXI ?? 0, d.qYI, d.qZI], J: V = [d.qXJ ?? 0, d.qYJ, d.qZJ];
      for (const g of [-1, 1]) {
        const s = from + ((g / Math.sqrt(3) + 1) / 2) * (end - from), k = (s - from) / (to - from);
        out.push({ at: add(a, ex, s), f: scale(as(d.frame, add(I, add(J, I, -1), k)), (end - from) / 2), m: [0, 0, 0] });
      }
    }
  }
  return out;
}

/** N, Vy, Vz, T, My and Mz at a cut, from the start end's forces and the loads before it. */
function atCut(e: Element, f: ElementForces3D, x: number): number[] {
  const { a, ex, ey, ez } = lineOf(e), cut = add(a, ex, x);
  let F: V = [0, 0, 0], M: V = [0, 0, 0];
  for (const p of [endsOf(e, f).i, ...pullsBefore(e, x)]) { F = add(F, p.f); M = add(add(M, p.m), cross(add(p.at, cut, -1), p.f)); }
  return [-dot(F, ex), dot(F, ey), dot(F, ez), dot(M, ex), dot(M, ey), dot(M, ez)];
}

describe('a member cut anywhere', () => {
  it.each(Object.keys(FAMILIES))('is in balance with its diagrams: %s', (family) => {
    let compared = 0;
    for (let seed = 1; seed <= 8; seed++) {
      structure(family, seed, (r) => {
        loadMembers(r, { projected: true, thermal: true });
        for (const e of [...modelStore.elements.values()]) if (e.type === 'frame' && r.chance(0.15)) modelStore.updateElement(e.id, { offset: { frame: 'local', i: { x: 0, y: r.uni(-0.2, 0.2), z: r.uni(-0.2, 0.2) }, j: { x: 0, y: 0, z: r.uni(-0.2, 0.2) } } } as never);
      });
      const r = solved();
      if (typeof r === 'string') continue;
      const q = new Rng(seed * 71 + 3), size = Math.max(...r.elementForces.flatMap((f) => [f.nStart, f.vyStart, f.vzStart, f.mxStart, f.myStart, f.mzStart].map(Math.abs)));
      for (const f of r.elementForces) {
        const e = modelStore.elements.get(f.elementId)!, read = KINDS.map((k) => prepareDiagramEvaluator3D(f, k)), { L } = lineOf(e);
        const steps = modelStore.loads.filter((l) => l.type === 'pointOnElement3d' && l.data.elementId === e.id).map((l) => (l.data as PointLoadOnElement3D).a / L);
        for (const t of [1e-9, 1 - 1e-9, q.uni(0, 1), q.uni(0, 1), ...steps.flatMap((s) => [s - 1e-6, s + 1e-6])]) {
          const want = atCut(e, f, t * L);
          KINDS.forEach((kind, k) => { compared++; expect(Math.abs(read[k]!(t) - want[k]!) / size, `${family} ${seed}, member ${e.id} at ${t}: ${kind} ${read[k]!(t)} for ${want[k]}`).toBeLessThan(1e-7); });
        }
      }
    }
    expect(compared).toBeGreaterThan(600);
  });
});

describe('where a diagram is drawn', () => {
  /** The side of its axis the drawn curve of a member goes to where its value is largest, as a vector. */
  function drawn(e: Element, f: ElementForces3D, kind: Diagram3DKind): { side: V; value: number; t: number } | null {
    const d = computeDiagram3D(f, kind), peak = d.points.reduce((a, b) => (Math.abs(b.value) > Math.abs(a.value) ? b : a)), at = d.points.indexOf(peak);
    if (Math.abs(peak.value) < 1e-6) return null;
    const group = createDiagramGroup3D(new Map([[e.id, e]]), modelStore.nodes as never, [f], kind, 1, false, false, modelStore.sections as never);
    let found: V | null = null;
    group.traverse((o) => {
      const p = ((o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined)?.getAttribute?.('position');
      if (found || !p || p.count !== 2 * d.points.length) return;
      found = [p.getX(2 * at + 1) - p.getX(2 * at), p.getY(2 * at + 1) - p.getY(2 * at), p.getZ(2 * at + 1) - p.getZ(2 * at)];
    });
    expect(found, `member ${e.id} ${kind}`).not.toBeNull();
    return { side: scale(found!, 1 / norm(found!)), value: peak.value, t: peak.t };
  }

  it('is the side in tension for every moment whose own plane it is drawn in', () => {
    let seen = 0;
    for (const family of ['space-frame', 'skew-frame', 'tower', 'pitched-nave', 'spring-frame']) for (let seed = 1; seed <= 4; seed++) {
      structure(family, seed, (r) => loadMembers(r));
      const r = solved();
      if (typeof r === 'string') continue;
      for (const f of r.elementForces) for (const kind of ['momentY', 'momentZ'] as const) {
        const e = modelStore.elements.get(f.elementId)!, d = drawn(e, f, kind), { ey, ez } = axesOf(e);
        if (!d) continue;
        const tension = kind === 'momentY' ? scale(ez, -d.value) : scale(ey, d.value), own = dot(d.side, scale(tension, 1 / norm(tension)));
        if (Math.abs(own) < 1e-3) continue;
        seen++;
        expect(own, `${family} ${seed}, member ${e.id} ${kind}`).toBeGreaterThan(0);
      }
    }
    expect(seen).toBeGreaterThan(300);
  });

  it('is the same side for every member alike, whatever rounding leaves of an axis square to it', () => {
    const r = new Rng(5);
    for (let k = 0; k < 4000; k++) {
      const t = r.uni(0, 2 * Math.PI), slope = r.uni(0, 0.55), L = r.uni(1, 9), a = { id: 1, x: r.uni(-9, 9), y: r.uni(-9, 9), z: r.uni(0, 9) };
      const b = { id: 2, x: a.x + L * Math.cos(t), y: a.y + L * Math.sin(t), z: a.z + slope * L };
      for (const kind of ['momentZ', 'shearY'] as const) expect(computeDiagramDisplayDirection(computeLocalAxes3D(a, b), getDiagramLocalDirection(kind)).sign, `${JSON.stringify([a, b])}`).toBe(1);
      for (const kind of ['momentY', 'shearZ', 'axial', 'torsion'] as const) expect(computeDiagramDisplayDirection(computeLocalAxes3D(a, b), getDiagramLocalDirection(kind)).sign).toBe(-1);
    }
  });

  it('turns with a structure turned about the vertical', () => {
    const r = new Rng(9);
    for (let k = 0; k < 300; k++) {
      const Q = anyRotation(r), c = Math.cos(k), s = Math.sin(k), turn = (v: V): V => [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]];
      const d = on(Q, [1, 0, 0]), at = (v: V, id: number) => ({ id, x: v[0], y: v[1], z: v[2] }), roll = r.uni(-180, 180);
      for (const dir of ['y', 'z'] as const) {
        const one = computeDiagramDisplayDirection(computeLocalAxes3D(at([0, 0, 0], 1), at(scale(d, 4), 2), undefined, roll), dir), two = computeDiagramDisplayDirection(computeLocalAxes3D(at([0, 0, 0], 1), at(turn(scale(d, 4)), 2), undefined, roll), dir);
        const moved = turn(scale([one.perpVec.x, one.perpVec.y, one.perpVec.z], one.sign));
        expect(norm(add(moved, scale([two.perpVec.x, two.perpVec.y, two.perpVec.z], two.sign), -1)), `${JSON.stringify(d)} roll ${roll} ${dir}`).toBeLessThan(1e-9);
      }
    }
  });
});
