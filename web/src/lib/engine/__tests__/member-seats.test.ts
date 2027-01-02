import { beforeAll, describe, expect, it } from 'vitest';
import { initSolver, solve3D } from '../wasm-solver';
import { computeLocalAxes3D } from '../local-axes-3d';
import { expandMemberOffsets, movedMemberEnds } from '../member-offsets';
import { eiOf, memberLocalCurve } from '../member-deflection';
import type { AnalysisResults3D, Displacement3D, ElementForces3D, SolverInput3D } from '../types-3d';
import type { Element } from '../../store/model.svelte';

beforeAll(async () => { await initSolver(); });

type P3 = [number, number, number];
const ARM = 0.25, SPAN = 6, Q = 2;
const BEAM = { id: 1, a: 0.0054, iy: 8.36e-5, iz: 6.04e-6, j: 2.0e-7 }, PURLIN = { id: 2, a: 0.0024, iy: 1.4e-5, iz: 1.5e-6, j: 5e-8 };

interface Case { turn?: number; cuts?: number; release?: boolean; tied?: boolean; /** Also pushed sideways along its length, and along itself at the first cut. */ pushed?: boolean; /** Pulled along itself by 5 kN at the first cut: on the node there, or on the member. */ pull?: 'node' | 'axis' }

/** A purlin of two spans over three beams 6 m apart, each fixed 3 m to either side. */
function floor({ turn = 0, cuts = 1, release = false, tied = false, pushed = false, pull }: Case = {}): { input: SolverInput3D; elements: Map<number, Element>; purlin: number[]; over: number[] } {
  const [c, s] = [Math.cos(turn * Math.PI / 180), Math.sin(turn * Math.PI / 180)];
  const nodes = new Map(), elements = new Map(), supports = new Map(), loads: unknown[] = [], model = new Map<number, Element>();
  const put = (x: number, y: number): number => { const id = nodes.size + 1; nodes.set(id, { id, x: c * x - s * y, y: s * x + c * y, z: 5 }); return id; };
  const bar = (i: number, j: number, sectionId: number, more: object = {}): number => {
    const id = elements.size + 1;
    elements.set(id, { id, type: 'frame', nodeI: i, nodeJ: j, materialId: 1, sectionId, releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false, ...more });
    model.set(id, { id, type: 'frame', nodeI: i, nodeJ: j, materialId: 1, sectionId } as Element);
    return id;
  };
  const over: number[] = [];
  for (const y of [0, SPAN, 2 * SPAN]) {
    const a = put(-3, y), m = put(0, y), b = put(3, y);
    bar(a, m, 1); bar(m, b, 1); over.push(m);
    for (const n of [a, b]) supports.set(supports.size + 1, { nodeId: n, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true });
  }
  const purlin: number[] = [];
  for (const k of [0, 1]) {
    const line: number[] = [over[k]!, ...Array.from({ length: cuts - 1 }, (_, i) => put(0, SPAN * (k + (i + 1) / cuts))), over[k + 1]!];
    if ((pushed || pull === 'node') && k === 0) loads.push({ type: 'nodal', data: { nodeId: line[1]!, fx: -5 * s, fy: 5 * c, fz: 0, mx: 0, my: 0, mz: 0 } });
    for (let i = 0; i < cuts; i++) {
      const ends = release ? { ...(i === 0 ? { releaseMyStart: true, releaseMzStart: true } : {}), ...(i === cuts - 1 ? { releaseMyEnd: true, releaseMzEnd: true } : {}) } : {};
      const id = bar(line[i]!, line[i + 1]!, 2, ends);
      purlin.push(id);
      if (pull === 'axis' && k === 0 && i === 0) loads.push({ type: 'pointOnElement', data: { elementId: id, a: SPAN / cuts, px: 5, py: 0, pz: 0 } });
      const o = { x: 0, y: 0, z: ARM };
      Object.assign(model.get(id)!, { offset: { frame: 'global', i: o, j: o }, ...(tied ? {} : { seat: { toward: [0, 0, 1] } }) });
      loads.push({ type: 'distributed', data: { elementId: id, qYI: pushed ? 0.7 : 0, qYJ: pushed ? 0.7 : 0, qZI: -Q, qZJ: -Q } });
    }
  }
  return { elements: model, purlin, over, input: { nodes, elements, supports, loads, materials: new Map([[1, { id: 1, e: 200000, nu: 0.3 }]]), sections: new Map([[1, BEAM], [2, PURLIN]]) } as unknown as SolverInput3D };
}

const solved = (f: ReturnType<typeof floor>): AnalysisResults3D => { expandMemberOffsets(f.input, f.elements); return solve3D(f.input) as AnalysisResults3D; };
const force = (r: AnalysisResults3D, id: number): ElementForces3D => r.elementForces.find((e) => e.elementId === id)!;
const moved = (r: AnalysisResults3D, id: number): Displacement3D => r.displacements.find((d) => d.nodeId === id)!;
const KEYS = ['nStart', 'vyStart', 'vzStart', 'mxStart', 'myStart', 'mzStart', 'myEnd', 'mzEnd'] as const;
const row = (e: ElementForces3D): number[] => KEYS.map((k) => e[k]);

/** The same model with a stiff bar in place of each seat: fixed to the beam, pinned to the purlin about the two axes it bends over, none of the new ties in it. */
function withBars(f: ReturnType<typeof floor>, E: number): AnalysisResults3D {
  const { input } = f, [from, to] = [input.nodes.get(f.over[0]!)!, input.nodes.get(f.over[1]!)!], axis = [to.x - from.x, to.y - from.y];
  expandMemberOffsets(input, f.elements);
  input.materials.set(9, { id: 9, e: E, nu: 0.3 });
  input.sections.set(9, { id: 9, a: 0.1, iy: 1e-2, iz: 1e-2, j: 2e-2 } as never);
  const kept = [];
  for (const c of input.constraints ?? []) {
    if (c.type === 'linearMPC') continue;
    if (c.type !== 'eccentricConnection' || !f.over.includes(c.masterNode)) { kept.push(c); continue; }
    const a = input.nodes.get(c.masterNode)!, b = input.nodes.get(c.slaveNode)!, along: P3 = [axis[0]! / SPAN, axis[1]! / SPAN, 0];
    const localY = { x: along[0], y: along[1], z: 0 }, ax = computeLocalAxes3D(a, b, localY);
    expect(Math.abs(ax.ey[0] * along[0] + ax.ey[1] * along[1])).toBeCloseTo(1, 9);
    const id = Math.max(...input.elements.keys()) + 1;
    input.elements.set(id, { id, type: 'frame', nodeI: a.id, nodeJ: b.id, materialId: 9, sectionId: 9, localYx: localY.x, localYy: localY.y, localYz: 0,
      releaseMyStart: false, releaseMzStart: false, releaseTStart: false, releaseMyEnd: false, releaseMzEnd: true, releaseTEnd: true } as never);
  }
  input.constraints = kept;
  return solve3D(input) as AnalysisResults3D;
}

describe('a purlin seated over its beams', () => {
  it('bends as over pinned supports: the twist of the beams gives it no moment', () => {
    const f = floor(), r = solved(f);
    const reaction = (k: number) => { const [a, b] = [force(r, 2 * k + 1), force(r, 2 * k + 2)]; return Math.abs(a.vzEnd) + Math.abs(b.vzStart); };
    const sag = [0, 1, 2].map((k) => -moved(r, f.over[k]!).uz), EI = 200e6 * PURLIN.iy;
    // Three moments over supports that settle: 2 M (L1 + L2) = −q (L1³ + L2³)/4 + 6EI (δ1 + δ3 − 2δ2)/L.
    const M = (Q * SPAN ** 3 / 2 - 6 * EI * (2 * sag[1]! - sag[0]! - sag[2]!) / SPAN) / (4 * SPAN);
    expect(Math.abs(force(r, f.purlin[0]!).myEnd)).toBeCloseTo(M, 4);
    expect(Math.abs(force(r, f.purlin[1]!).myStart)).toBeCloseTo(M, 4);
    expect(force(r, f.purlin[0]!).myStart).toBeCloseTo(0, 8);
    expect(reaction(0) + reaction(1) + reaction(2)).toBeCloseTo(2 * Q * SPAN, 6);
    const fixed = solved(floor({ tied: true }));
    expect(Math.abs(force(fixed, f.purlin[0]!).myStart)).toBeGreaterThan(1e-3);
  });

  it('is what stiff bars pinned to the purlin give, square to the axes and turned in plan', () => {
    for (const turn of [0, 30, 90]) {
      const got = solved(floor({ turn, cuts: 2, pushed: true })), want = withBars(floor({ turn, cuts: 2, pushed: true }), 2e5), all = floor({ turn, cuts: 2 });
      const size = Math.max(...want.elementForces.flatMap(row).map(Math.abs));
      for (const id of all.elements.keys()) row(force(got, id)).forEach((v, k) => expect(Math.abs(v - row(force(want, id))[k]!) / size, `turn ${turn}, member ${id}, ${KEYS[k]}`).toBeLessThan(1e-4));
    }
  });

  it('takes a force on the member along its axis, and one on a node at the height of the node', () => {
    for (const turn of [0, 30]) for (const pull of ['axis', 'node'] as const) {
      const f = floor({ turn, cuts: 2, pull }), plain = solved(floor({ turn, cuts: 2 })), all = [solved(f), withBars(floor({ turn, cuts: 2, pull }), 2e7)];
      for (const r of all) {
        const lift = (at: number) => [1, 3].reduce((t, k) => { const n = 3 * at + k, up = (x: AnalysisResults3D) => x.reactions.find((e) => e.nodeId === n)!.fz; return t + up(r) - up(plain); }, 0);
        const lifts = [0, 1, 2].map(lift), twist = [0, 1, 2].reduce((t, k) => t + force(r, 2 * k + 1).mxEnd - force(r, 2 * k + 2).mxStart, 0);
        expect(Math.abs(twist)).toBeCloseTo(5 * ARM, 5);
        expect(lifts.reduce((t, v) => t + v, 0)).toBeCloseTo(0, 6);
        expect(Math.abs(lifts[1]! * SPAN + lifts[2]! * 2 * SPAN)).toBeCloseTo(pull === 'axis' ? 0 : 5 * ARM, 5);
        const over = [force(r, f.purlin[1]!).myEnd, force(r, f.purlin[2]!).myStart].map(Math.abs);
        expect(over[0]).toBeCloseTo(over[1]!, 5);
      }
    }
  });

  it('of simple spans stays held, and carries no moment at its ends', () => {
    for (const turn of [0, 30]) {
      const f = floor({ turn, release: true }), r = solved(f);
      for (const id of f.purlin) { const e = force(r, id); for (const k of ['myStart', 'myEnd', 'mzStart', 'mzEnd'] as const) expect(Math.abs(e[k])).toBeLessThan(1e-7); }
      expect(Math.max(...r.displacements.flatMap((d) => [d.ux, d.uy, d.uz, d.rx, d.ry, d.rz]).map(Math.abs))).toBeLessThan(0.1);
    }
  });

  it('draws the curve it bends into, with its own turn at each seat and not the beam’s', () => {
    for (const turn of [0, 30]) {
      const whole = floor({ turn }), r = solved(whole), cut = floor({ turn, cuts: 4 }), fine = solved(cut);
      whole.purlin.forEach((id, k) => {
        const e = whole.elements.get(id)!, at = (n: number) => whole.input.nodes.get(n)!;
        const ends = movedMemberEnds(e, at(e.nodeI), at(e.nodeJ), moved(r, e.nodeI), moved(r, e.nodeJ));
        const c = memberLocalCurve(ends.pI, ends.pJ, ends.dI, ends.dJ, force(r, id), eiOf({ e: 200000 }, PURLIN as never))!;
        [1, 2, 3].forEach((q) => {
          const node = cut.input.elements.get(cut.purlin[4 * k + q - 1]!)!.nodeJ, d = moved(fine, node), i = c.xi.findIndex((xi) => Math.abs(xi - q / 4) < 1e-9);
          const got = [0, 1, 2].map((a) => c.ex[a]! * c.u[i]! + c.ey[a]! * c.v[i]! + c.ez[a]! * c.w[i]!);
          [d.ux, d.uy, d.uz].forEach((v, a) => expect(got[a], `turn ${turn}, span ${k}, quarter ${q}, ${'xyz'[a]}`).toBeCloseTo(v, 7));
        });
      });
    }
  });

  it('keeps the curve of a member that turns with its joints', () => {
    const f = floor({ tied: true }), r = solved(f);
    for (const id of f.purlin) {
      const e = { ...f.elements.get(id)! }, at = (n: number) => f.input.nodes.get(n)!, curve = (seated: boolean) => {
        const m = movedMemberEnds({ ...e, ...(seated ? { seat: { toward: [0, 0, 1] as P3 } } : {}) }, at(e.nodeI), at(e.nodeJ), moved(r, e.nodeI), moved(r, e.nodeJ));
        return memberLocalCurve(m.pI, m.pJ, m.dI, m.dJ, force(r, id), eiOf({ e: 200000 }, PURLIN as never))!;
      };
      const [a, b] = [curve(false), curve(true)];
      a.v.forEach((v, k) => expect(b.v[k]).toBeCloseTo(v, 9));
      a.w.forEach((v, k) => expect(b.w[k]).toBeCloseTo(v, 9));
    }
  });
});
