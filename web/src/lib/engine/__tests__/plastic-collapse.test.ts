/**
 * Plastic collapse, step by step, against the collapse loads of the classic
 * cases — which the kinematic theorem gives exactly: the lowest load among
 * all mechanisms, equal (uniqueness) to the highest statically admissible
 * one. Each also has to form its hinges where the theory puts them.
 */
import { describe, it, expect } from 'vitest';
import { plasticCollapse2D, plasticHistory2D } from '../plastic-collapse';
import { solve } from '../wasm-solver';
import { computeDiagramValueAt } from '../diagrams';
import type { SolverInput, SolverLoad } from '../types';

const MP = 100;
type El = [number, number, number, ('frame' | 'truss')?];
function model(nodes: Array<[number, number, number]>, elements: El[], supports: Array<[number, string]>, loads: SolverLoad[]): SolverInput {
  return {
    nodes: new Map(nodes.map(([id, x, z]) => [id, { id, x, z }])),
    materials: new Map([[1, { id: 1, e: 200_000, nu: 0.3 }]]),
    sections: new Map([[1, { id: 1, a: 0.01, iz: 1e-4 }]]),
    elements: new Map(elements.map(([id, i, j, type]) => [id, { id, type: type ?? 'frame', nodeI: i, nodeJ: j, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
    supports: new Map(supports.map(([nodeId, type], k) => [k + 1, { id: k + 1, nodeId, type: type as never }])),
    loads,
  } as unknown as SolverInput;
}
const run = (m: SolverInput, np = Infinity) => plasticHistory2D(m, { mp: () => MP, np: () => np });
const P = (nodeId: number, fx: number, fz: number): SolverLoad => ({ type: 'nodal', data: { nodeId, fx, fz, my: 0 } });
const q = (elementId: number, v: number): SolverLoad => ({ type: 'distributed', data: { elementId, qI: v, qJ: v } });
const pOn = (elementId: number, a: number, p: number): SolverLoad => ({ type: 'pointOnElement', data: { elementId, a, p } });

describe('plastic collapse, step by step', () => {
  it('simply supported beam, central point load: one hinge at midspan, λc = 4Mp/(PL)', () => {
    const r = run(model([[1, 0, 0], [2, 6, 0]], [[1, 1, 2]], [[1, 'pinned'], [2, 'rollerX']], [pOn(1, 3, -10)]));
    expect(r.isMechanism).toBe(true);
    expect(r.hinges).toHaveLength(1);
    expect(r.hinges[0].x).toBeCloseTo(3, 6);
    expect(r.collapseFactor).toBeCloseTo((4 * MP) / (10 * 6), 6);
  });

  it('simply supported beam, uniform load: one hinge at midspan, λc = 8Mp/(qL²)', () => {
    const r = run(model([[1, 0, 0], [2, 6, 0]], [[1, 1, 2]], [[1, 'pinned'], [2, 'rollerX']], [q(1, -10)]));
    expect(r.hinges).toHaveLength(1);
    expect(r.hinges[0].x).toBeCloseTo(3, 1);
    expect(r.collapseFactor).toBeCloseTo((8 * MP) / (10 * 36), 3);
    expect(r.isMechanism).toBe(true);
  });

  it('cantilever, tip load: one hinge at the wall, λc = Mp/(PL)', () => {
    const r = run(model([[1, 0, 0], [2, 3, 0]], [[1, 1, 2]], [[1, 'fixed']], [P(2, 0, -15)]));
    expect(r.hinges).toHaveLength(1);
    expect(r.hinges[0].x).toBeCloseTo(0, 6);
    expect(r.collapseFactor).toBeCloseTo(MP / 45, 6);
  });

  it('#758 — confirms fixed-end bending with bounded axial span forces', () => {
    const input = model([[1, 0, 0], [2, 4, 0]], [[1, 1, 2]], [[1, 'fixed'], [2, 'fixed']],
      [q(1, -1), { type: 'axialDistributed', data: { elementId: 1, qI: 1, qJ: 1 } }]);
    const r = plasticCollapse2D(input, { mp: () => 1, np: () => 4 });
    expect(r.withheld).toBeFalsy();
    expect(r.isMechanism).toBe(true);
    expect(r.collapseFactor).toBeCloseTo(1, 12);
  });

  it('#2608 — Basic certifies the diagonal truss at its irrational yield factor', () => {
    const input = model([[1, 0, 0], [2, 1, 1]], [[1, 1, 2, 'truss']], [[1, 'pinned'], [2, 'rollerZ']], [P(2, 0, -1)]);
    const r = plasticCollapse2D(input, { mp: () => Infinity, np: () => 1 });
    expect(r.withheld).toBeFalsy();
    expect(r.isMechanism).toBe(true);
    expect(r.collapseFactor).toBeCloseTo(Math.SQRT1_2, 15);
  });

  it('accepts the free truss motion created by axial yield (#2608)', () => {
    const load = 15;
    const capacity = 30;
    const input = model([[1, -3, 0], [2, 3, 0], [3, 0, 0], [4, 0, 4]],
      [[1, 1, 3, 'truss'], [2, 2, 3, 'truss'], [3, 3, 4, 'truss']],
      [[1, 'pinned'], [2, 'pinned'], [4, 'pinned']], [P(3, 0, -load)]);
    const options = { mp: () => Infinity, np: (id: number) => id === 3 ? capacity : Infinity, maxEvents: 1 };

    const result = plasticCollapse2D(input, options);
    expect(result.isMechanism).toBe(true);
    expect(result.unresolved).toBeUndefined();
    expect(result.steps).toHaveLength(1);
    expect(result.hinges).toHaveLength(1);
    expect(result.hinges[0]).toMatchObject({ elementId: 3, kind: 'axial' });
    expect(result.collapseFactor).toBeCloseTo(capacity / load, 6);

    input.elements.delete(3);
    expect(() => plasticCollapse2D(input, options)).toThrow(/without straining its attached truss members/);
  });

  it('fixed-fixed beam, central load: ends and midspan together (all at PL/8), λc = 8Mp/(PL)', () => {
    const r = run(model([[1, 0, 0], [2, 6, 0]], [[1, 1, 2]], [[1, 'fixed'], [2, 'fixed']], [pOn(1, 3, -10)]));
    expect(r.hinges).toHaveLength(3);
    expect(r.steps).toHaveLength(1);
    expect(r.collapseFactor).toBeCloseTo((8 * MP) / 60, 5);
  });

  it('fixed-fixed beam, off-centre load: the near wall first, then the far wall and the load point', () => {
    const r = run(model([[1, 0, 0], [2, 6, 0]], [[1, 1, 2]], [[1, 'fixed'], [2, 'fixed']], [pOn(1, 2, -10)]));
    // Mechanism: λP·δ = Mp(θ1 + θ1 + θ3 + θ3) with δ = 2θ1 = 4θ3 → λP = 2Mp(1/2 + 1/4).
    expect(r.collapseFactor).toBeCloseTo((2 * MP * (1 / 2 + 1 / 4)) / 10, 5);
    expect(r.hinges[0].x).toBeCloseTo(0, 6);
    expect(r.hinges.map((h) => +h.x.toFixed(6)).sort((a, b) => a - b)).toEqual([0, 2, 6]);
  });

  it('propped cantilever, uniform load: wall first, then the span at 0.414 L from the prop; λc = 11.657 Mp/(qL²)', () => {
    const L = 6;
    const r = run(model([[1, 0, 0], [2, L, 0]], [[1, 1, 2]], [[1, 'fixed'], [2, 'rollerX']], [q(1, -10)]));
    expect(r.hinges).toHaveLength(2);
    expect(r.hinges[0].x).toBeCloseTo(0, 6);
    expect(L - r.hinges[1].x).toBeCloseTo((Math.SQRT2 - 1) * L, 1);
    expect(r.collapseFactor / ((2 * (3 + 2 * Math.SQRT2) * MP) / (10 * L * L))).toBeCloseTo(1, 3);
  });

  it('two-span continuous beam, uniform load: each span collapses as a propped cantilever', () => {
    const L = 5;
    const r = run(model([[1, 0, 0], [2, L, 0], [3, 2 * L, 0]], [[1, 1, 2], [2, 2, 3]],
      [[1, 'pinned'], [2, 'rollerX'], [3, 'rollerX']], [q(1, -10), q(2, -10)]));
    expect(r.isMechanism).toBe(true);
    expect(r.collapseFactor / ((2 * (3 + 2 * Math.SQRT2) * MP) / (10 * L * L))).toBeCloseTo(1, 3);
  });

  it('portal frame, sway plus beam load: the combined mechanism governs, λc = 6Mp/(P·(h + L/2))', () => {
    const h = 4, L = 6;
    const r = run(model([[1, 0, 0], [2, 0, h], [3, L, h], [4, L, 0]], [[1, 1, 2], [2, 2, 3], [3, 3, 4]],
      [[1, 'fixed'], [4, 'fixed']], [P(2, 1, 0), pOn(2, L / 2, -1)]));
    expect(r.isMechanism).toBe(true);
    expect(r.hinges).toHaveLength(4);
    expect(r.collapseFactor).toBeCloseTo((6 * MP) / (h + L / 2), 4);
  });

  it('a temperature does not move the collapse load (uniqueness)', () => {
    const base = model([[1, 0, 0], [2, 6, 0]], [[1, 1, 2]], [[1, 'fixed'], [2, 'fixed']], [pOn(1, 3, -10)]);
    const heated = { ...base, loads: [...base.loads, { type: 'thermal', data: { elementId: 1, dtUniform: 0, dtGradient: 30 } } as SolverLoad] };
    expect(run(heated).collapseFactor).toBeCloseTo(run(base).collapseFactor, 4);
  });

  it('a truss yields bar by bar: the isostatic two-bar truss collapses at the first, at Np/N', () => {
    // Symmetric two-bar truss, apex load 10: each bar carries 10/(2 sin 45°).
    const r = run(model([[1, 0, 0], [2, 4, 0], [3, 2, 2]], [[1, 1, 3, 'truss'], [2, 2, 3, 'truss']],
      [[1, 'pinned'], [2, 'pinned']], [P(3, 0, -10)]), 70);
    const N = 10 / (2 * Math.SQRT1_2);
    expect(r.isMechanism).toBe(true);
    expect(r.collapseFactor).toBeCloseTo(70 / N, 6);
    expect(r.hinges.every((x) => x.kind === 'axial')).toBe(true);
  });

  it('a funicular three-hinged arch carries no moment: it fails by crushing, at Np/N of its most compressed members', () => {
    // Parabolic arch, span 10, rise 4, crown hinge drawn on both members that meet there.
    const xs = [0, 1.25, 2.5, 3.75, 5, 6.25, 7.5, 8.75, 10];
    const m = model(xs.map((x, i) => [i + 1, x, (16 * x * (10 - x)) / 100] as [number, number, number]),
      xs.slice(1).map((_, i) => [i + 1, i + 1, i + 2] as El), [[1, 'pinned'], [9, 'pinned']],
      xs.slice(1, -1).map((_, i) => P(i + 2, 0, -10)));
    m.elements.get(4)!.hingeEnd = true;
    m.elements.get(5)!.hingeStart = true;
    // H = M0(crown)/f = 100/4 = 25; at the springings V = 35.
    const N = Math.hypot(25, 35);
    const r = run(m, 1000);
    expect(r.isMechanism).toBe(true);
    expect(r.collapseFactor).toBeCloseTo(1000 / N, 4);
    expect(r.hinges.every((h) => h.kind === 'axial')).toBe(true);
    expect(new Set(r.hinges.map((h) => h.elementId))).toEqual(new Set([1, 8]));
  });

  it('a frame member that yields axially under a transverse load is itself the mechanism', () => {
    // Propped cantilever pulled hard along its axis, lightly loaded across it.
    const m = model([[1, 0, 0], [2, 6, 0], [3, 12, 0]], [[1, 1, 2], [2, 2, 3]], [[1, 'fixed'], [3, 'rollerX']],
      [P(3, 100, 0), q(2, -0.1)]);
    const r = run(m, 500);
    expect(r.isMechanism).toBe(true);
    expect(r.hinges[0].kind).toBe('axial');
    expect(r.collapseFactor).toBeCloseTo(5, 4);
  });
});

describe('one hinge where two members meet', () => {
  it('does not apply at a fixed support: each member end there is its own hinge', () => {
    // A propped span (pin–fixed, q₁L² = a) beside a span fixed at both ends
    // (q₂L² = 1.5a), sharing the fixed support. Both ends there reach Mp
    // together (a/8 = 1.5a/12). The fixed–fixed span collapses first, at
    // 16Mp/(q₂L²); the propped one would only at 11.657Mp/(q₁L²).
    const L = 4;
    const r = run(model([[1, 0, 0], [2, L, 0], [3, 2 * L, 0]], [[1, 1, 2], [2, 2, 3]],
      [[1, 'pinned'], [2, 'fixed'], [3, 'fixed']], [q(1, -10), q(2, -15)]));
    expect(r.isMechanism).toBe(true);
    expect(r.collapseFactor).toBeCloseTo((16 * MP) / (15 * L * L), 2);
  });
});

describe('a span load: its hinge is one section, at the peak of the moment, and GH + 1 hinges at most', () => {
  const peakRatio = (r: ReturnType<typeof plasticHistory2D>, mp: (id: number) => number, k: number) => {
    expect(r.steps[k].results.elementForces.map(ef => ef.elementId).sort()).toEqual([1, 2, 3]);
    return Math.max(...r.steps[k].results.elementForces.flatMap((ef) =>
      Array.from({ length: 2001 }, (_, i) => Math.abs(computeDiagramValueAt('moment', i / 2000, ef)) / mp(ef.elementId))));
  };
  const closed = (r: ReturnType<typeof plasticHistory2D>) => r.hinges.filter((h) => h.unloadedAt !== undefined).length;
  const hinge = (h: { elementId: number; x: number; loadFactor: number }) => ({ m: h.elementId, x: h.x, lambda: h.loadFactor });

  it('fixed-fixed beam, uniform load: both ends at 12Mp/(qL²), then midspan at 16Mp/(qL²); three hinges, GH = 3', () => {
    const L = 6;
    const r = run(model([[1, 0, 0], [2, L, 0]], [[1, 1, 2]], [[1, 'fixed'], [2, 'fixed']], [q(1, -10)]));
    expect(r.isMechanism && !r.unresolved).toBe(true);
    expect(r.degree).toBe(3);
    expect(closed(r)).toBe(0);
    expect(r.hinges.map(hinge)).toEqual([
      { m: 1, x: expect.closeTo(0, 9), lambda: expect.closeTo((12 * MP) / (10 * L * L), 9) },
      { m: 1, x: expect.closeTo(L, 9), lambda: expect.closeTo((12 * MP) / (10 * L * L), 9) },
      { m: 1, x: expect.closeTo(L / 2, 9), lambda: expect.closeTo((16 * MP) / (10 * L * L), 9) },
    ]);
    expect(r.collapseFactor).toBeCloseTo((16 * MP) / (10 * L * L), 9);
  });

  it('propped cantilever, uniform load: the wall at 8Mp/(qL²), then the span at (√2 − 1)L from the prop, (6 + 4√2)Mp/(qL²)', () => {
    const L = 6;
    const r = run(model([[1, 0, 0], [2, L, 0]], [[1, 1, 2]], [[1, 'fixed'], [2, 'rollerX']], [q(1, -10)]));
    expect(r.degree).toBe(1);
    expect(closed(r)).toBe(0);
    expect(r.hinges.map(hinge)).toEqual([
      { m: 1, x: expect.closeTo(0, 9), lambda: expect.closeTo((8 * MP) / (10 * L * L), 9) },
      { m: 1, x: expect.closeTo((2 - Math.SQRT2) * L, 9), lambda: expect.closeTo(((6 + 4 * Math.SQRT2) * MP) / (10 * L * L), 9) },
    ]);
  });

  const MPC = 1687.5, MPB = 3125;
  const mpPortal = (id: number) => (id === 2 ? MPB : MPC);
  /** The Basic course's portal: columns 0.3×0.3, beam 0.2×0.5, E = 30 GPa, q = 15 kN/m on the 6 m beam, H at the 4 m left head. */
  const portalUdl = (H: number, solve = plasticHistory2D) => {
    const m = model([[1, 0, 0], [2, 0, 4], [3, 6, 4], [4, 6, 0]], [[1, 1, 2], [2, 2, 3], [3, 4, 3]],
      [[1, 'fixed'], [4, 'fixed']], [P(2, H, 0), q(2, -15)]);
    m.materials = new Map([[1, { id: 1, e: 30_000, nu: 0.2 }]]);
    m.sections = new Map([[1, { id: 1, a: 0.09, iz: 0.000675 }], [2, { id: 2, a: 0.1, iz: 0.002083 }]]);
    m.elements.get(2)!.sectionId = 2;
    return solve(m, { mp: mpPortal, np: () => Infinity });
  };

  it('the Basic panel releases the beam and portal collapse factors independently of hinge history', () => {
    const beam = (support: string) => model([[1, 0, 0], [2, 6, 0]], [[1, 1, 2]], [[1, 'fixed'], [2, support]], [q(1, -10)]);
    for (const [support, coefficient] of [['fixed', 16], ['rollerX', 6 + 4 * Math.SQRT2]] as const) {
      const result = plasticCollapse2D(beam(support), { mp: () => MP, np: () => Infinity });
      expect(result.withheld).toBeFalsy();
      expect(result.collapseFactor).toBeCloseTo(coefficient * MP / (10 * 36), 6);
    }
    const portal = portalUdl(10, plasticCollapse2D);
    expect(portal.withheld).toBeFalsy();
    expect(portal.collapseFactor).toBeCloseTo(1925 / 27, 6);
  });

  it('the Basic "Portal Frame" (H = 10 kN): right column head, the beam where its moment first peaks (it then moves to midspan), right base, left column head at 1925/27', () => {
    const r = portalUdl(10);
    expect(r.isMechanism && !r.unresolved).toBe(true);
    expect(r.degree).toBe(3);
    expect(closed(r)).toBe(0);
    expect(r.hinges).toHaveLength(4);
    expect(r.steps).toHaveLength(4);
    expect(r.hinges.map(hinge)).toEqual([
      { m: 3, x: expect.closeTo(4, 9), lambda: expect.closeTo(53.7855, 3) },
      { m: 2, x: expect.closeTo(3, 9), lambda: expect.closeTo(63.8108, 3) },
      { m: 3, x: expect.closeTo(0, 9), lambda: expect.closeTo(66.4501, 3) },
      { m: 1, x: expect.closeTo(4, 9), lambda: expect.closeTo(1925 / 27, 9) },
    ]);
    expect(r.collapseFactor).toBeCloseTo(1925 / 27, 9);
    for (let k = 0; k < r.steps.length; k++) expect(peakRatio(r, mpPortal, k)).toBeLessThanOrEqual(1 + 1e-9);
  });

  it('a lateral load that makes the combined mechanism govern: both bases, the right head and the beam where the mechanism puts it', () => {
    const lambda = (x: number) => (2 * MPC + (6 * (MPB + MPC)) / (6 - x)) / (30 * 4 + (15 * 6 * x) / 2);
    let a = 0, b = 6;
    for (let i = 0; i < 200; i++) { const c = a + (b - a) * 0.382, d = a + (b - a) * 0.618; if (lambda(c) < lambda(d)) b = d; else a = c; }
    const x = (a + b) / 2;
    const panel = portalUdl(30, plasticCollapse2D);
    expect(panel.withheld).toBeFalsy();
    expect(panel.collapseFactor).toBeCloseTo(lambda(x), 6);
    const r = portalUdl(30);
    expect(closed(r)).toBe(0);
    expect(r.hinges.length).toBeLessThanOrEqual(r.degree + 1);
    expect(r.collapseFactor).toBeCloseTo(lambda(x), 9);
    expect(r.collapseFactor).toBeLessThan(Math.min((4 * MPC) / (30 * 4), (8 * (MPC + MPB)) / (15 * 36)));
    const at = r.hinges.map(hinge).sort((p, s) => p.m - s.m || p.x - s.x);
    expect(at.map((h) => [h.m, h.x])).toEqual([[1, expect.closeTo(0, 9)], [2, expect.closeTo(x, 6)], [3, expect.closeTo(0, 9)], [3, expect.closeTo(4, 9)]]);
    for (let k = 0; k < r.steps.length; k++) expect(peakRatio(r, mpPortal, k)).toBeLessThanOrEqual(1 + 1e-9);
  });

  it('a lateral load that makes the sway mechanism govern: the four column ends, 4Mp/(Hh)', () => {
    const r = portalUdl(60);
    expect(closed(r)).toBe(0);
    expect(r.hinges).toHaveLength(4);
    expect(r.hinges.every((h) => h.elementId !== 2)).toBe(true);
    expect(r.collapseFactor).toBeCloseTo((4 * MPC) / (60 * 4), 9);
  });
});

function checkPortalReversal(force: number, independent: boolean) {
  const height = 4;
  const m = model([[1, 0, 0], [2, 0, height], [3, 6, height], [4, 6, 0]], [[1, 1, 2], [2, 2, 3], [3, 4, 3]],
    [[1, 'pinned'], [4, 'pinned']], [P(1, 0, -1e11), P(2, force, 0), q(2, -15)]);
  const initial = new Map(solve(m).elementForces.map(e => [e.elementId, computeDiagramValueAt('moment', 1, e)]));
  const mp = (id: number) => id === 2 ? 1e5 : Math.abs(initial.get(id)!);
  if (independent) {
    m.nodes.set(5, { id: 5, x: 10, z: 0 });
    m.nodes.set(6, { id: 6, x: 11, z: 0 });
    m.elements.set(4, { ...m.elements.get(1)!, id: 4, nodeI: 5, nodeJ: 6 });
    m.supports.set(3, { id: 3, nodeId: 5, type: 'fixed' });
    m.loads.push(P(6, 0, -1e8));
  }
  const result = plasticHistory2D(m, { mp: id => id === 4 ? Infinity : mp(id), np: () => Infinity });
  const reversing = force > 0 ? 1 : 3;
  const first = result.steps[0];
  expect(first.loadFactor).toBeCloseTo(1, 12);
  expect(first.hingesFormed.map(h => h.elementId)).toEqual([1, 3]);
  const next = result.steps[1];
  expect(next.hingesFormed).toHaveLength(1);
  expect(next.hingesFormed[0]).toMatchObject({ elementId: reversing, x: height, moment: -initial.get(reversing)! });
  expect(next.loadFactor).toBeCloseTo(1 + 2 * mp(reversing) / (Math.abs(force) * height), 9);
  expect(result.hinges.find(h => h.elementId === reversing)!.unloadedAt).toBeCloseTo(first.loadFactor, 12);
}

it.each([-1, 1])('known wrong result: #758 — the unloading column reaches its opposite moment first with lateral load %s', force => {
  checkPortalReversal(force, false);
});

it.skip.each([-1, 1])('known wrong result: #1927 an independent high-moment cantilever preserves portal reversal %s', force => {
  checkPortalReversal(force, true);
});

it.skip('known wrong result: #1927 cancelling distributed loads preserve the single constant-moment hinge', () => {
  const couple: SolverLoad = { type: 'nodal', data: { nodeId: 2, fx: 0, fz: 0, my: 8 } };
  const m = model([[1, 0, 0], [2, 0.25, 0]], [[1, 1, 2]], [[1, 'fixed']], [couple]);
  m.materials.get(1)!.e = 1;
  m.sections.get(1)!.iz = 1;
  const reference = run(m);
  expect(reference.hinges).toHaveLength(1);
  m.loads.push(q(1, 2), q(1, -2));
  const combined = run(m);
  expect(combined.hinges).toEqual(reference.hinges);
  expect(combined.collapseFactor).toBeCloseTo(MP / 8, 12);
});

it('known wrong result: #1927 — one requested subdivision still resolves the midspan uniform-load hinge', () => {
  const input = model([[1, 0, 0], [2, 6, 0]], [[1, 1, 2]], [[1, 'pinned'], [2, 'rollerX']], [q(1, -10)]);
  for (const solve of [plasticHistory2D, plasticCollapse2D]) {
    const r = solve(input, { mp: () => MP, np: () => Infinity, samples: 1 });
    expect(r.hinges).toHaveLength(1);
    expect(r.hinges[0].x).toBeCloseTo(3, 9);
    expect(r.collapseFactor).toBeCloseTo(8 * MP / (10 * 6 ** 2), 9);
  }
});

it.each(['guidedX', 'guidedZ'])('known wrong result: #758 — both ends at a %s joint form independently', support => {
  const input = model([[1, 0, 0], [2, 4, 0], [3, 8, 0]], [[1, 1, 2], [2, 2, 3]],
    [[1, 'pinned'], [2, support], [3, 'rollerX']], [q(1, -1), q(2, -1)]);
  const atJoint = run(input).hinges.filter(h => h.kind === 'bending' &&
    ((h.elementId === 1 && h.position === 1) || (h.elementId === 2 && h.position === 0)));
  expect(atJoint.map(h => h.elementId).sort()).toEqual([1, 2]);
});

it('known wrong result: #758 — splitting a uniform load at its peak retains one midspan hinge', () => {
  const half = (a: number, b: number): SolverLoad => ({ type: 'distributed', data: { elementId: 1, qI: -10, qJ: -10, a, b } });
  for (const loads of [[half(0, 3), half(3, 6)], [q(1, -10)]]) {
    const r = run(model([[1, 0, 0], [2, 6, 0]], [[1, 1, 2]], [[1, 'pinned'], [2, 'rollerX']], loads));
    expect(r.hinges).toHaveLength(1);
    expect(r.hinges[0]!.x).toBeCloseTo(3, 9);
    expect(r.collapseFactor).toBeCloseTo(8 * MP / (10 * 6 ** 2), 9);
  }
});

it('known wrong result: #1927 — identical span loads only form hinges at capacities actually reached', () => {
  for (const extra of [0, 0.00005]) {
    const frame = model([[1, 0, 0], [2, 6, 0], [3, 0, 2], [4, 6, 2]], [[1, 1, 2], [2, 3, 4]],
      [[1, 'pinned'], [2, 'rollerX'], [3, 'pinned'], [4, 'rollerX']], [q(1, -10), q(2, -10)]);
    const capacities = { mp: (id: number) => MP + (id === 2 ? extra : 0), np: () => Infinity };
    for (const compute of [plasticHistory2D, plasticCollapse2D]) {
      const result = compute(frame, capacities);
      expect(result.collapseFactor).toBeCloseTo(8 * MP / (10 * 36), 9);
      expect(result.hinges.map(h => h.elementId).sort()).toEqual(extra === 0 ? [1, 2] : [1]);
    }
  }
});
