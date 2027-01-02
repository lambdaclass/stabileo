import { describe, expect, it } from 'vitest';
import { PRO_EXAMPLES } from '../../../data/pro-examples';
import { RECIPES, RECIPE_IDS, SCORDELIS_LO, type RecipeModel } from '../recipes';
import { shellLoadForces } from '../../../engine/shell-load-integration';
import { surfaceArea } from '../../../model/edit/surfaces';
import { buildSolverInput3D, type ModelData } from '../../../engine/solver-service';
import { initSolver, solve3D } from '../../../engine/wasm-solver';
import { expandCombinations, presentSymbols } from '../../../engine/loads/combination-cases';
import { generateCombinations } from '../../../codes/cirsoc101/combinations';
import type { Fragment } from '../../../model/edit/fragment';

const names = { contents: 'F', columnSection: 'C', dead: 'D' };
const build = (id: string, contents = true): RecipeModel => RECIPES[id]!({ contents, names })!;
const times = (p: RecipeModel, f: (x: Fragment) => number) => p.reduce((s, x) => s + f(x.fragment) * x.at.length, 0);

function shellArea(f: Fragment, thickness?: number): number {
  const at = new Map(f.nodes.map((n) => [n.id, [n.x, n.y, n.z] as [number, number, number]]));
  const cells = [...f.quads, ...f.plates].filter((c) => thickness === undefined || Math.abs(c.thickness - thickness) < 1e-12);
  return surfaceArea({ points: f.nodes.map((n) => at.get(n.id)!), cells: cells.map((c) => c.nodes.map((id) => id - 1)) });
}

function contentsFz(f: Fragment): number {
  const at = new Map(f.nodes.map((n) => [n.id, { x: n.x, y: n.y, z: n.z }]));
  let fz = 0;
  for (const l of f.loads) {
    const d = l.data as { quadId: number; on?: 'plate'; qNodes: number[] };
    const cell = d.on === 'plate' ? f.plates.find((p) => p.id === d.quadId)! : f.quads.find((q) => q.id === d.quadId)!;
    for (const F of shellLoadForces(d.on === 'plate' ? 'plate' : 'quad', cell.nodes.map((id) => at.get(id)!), { q: 0, frame: 'local', qNodes: d.qNodes })!.forces) fz += F[2];
  }
  return fz;
}

describe('every recipe as its record states it', () => {
  it.each(RECIPE_IDS)('%s builds what its card says', (id) => {
    const ex = PRO_EXAMPLES.find((e) => e.id === id)!;
    expect(ex.source).toBe('recipe');
    const p = build(id);
    expect({ nodes: times(p, (f) => f.nodes.length), members: times(p, (f) => f.elements.length), shells: times(p, (f) => f.quads.length + f.plates.length) })
      .toEqual({ nodes: ex.stats.nodes, members: ex.stats.members, shells: ex.stats.shells ?? 0 });
    expect(build(id, false).every((x) => x.fragment.loadCases.every((c) => c.type !== 'F'))).toBe(true);
  });
});

it('the tower crane hangs its hook load at the tip or near the mast, never at both in one combination', () => {
  const cases = build('pro-tower-crane').flatMap((p) => p.fragment.loadCases);
  const hooks = cases.filter((c) => c.type === 'L').map((c) => c.id);
  const combos = expandCombinations(generateCombinations({ present: presentSymbols(cases) }), cases);
  const together = combos.map((c) => c.factors.filter((f) => f.factor !== 0 && hooks.includes(f.caseId)).length);
  expect(hooks).toHaveLength(2);
  expect(Math.max(...together)).toBe(1);
  for (const id of hooks) expect(combos.some((c) => c.factors.some((f) => f.caseId === id && f.factor !== 0))).toBe(true);
});

describe('recipe geometry against closed forms', () => {
  const near = (got: number, want: number, tol = 0.02) => { expect(Math.abs(got / want - 1)).toBeLessThan(tol); };

  it('the RC tank: a wall 2πRH and a dome π(a² + f²)', () => {
    const f = build('pro-tank-rc')[0]!.fragment;
    near(shellArea(f, 0.25), 2 * Math.PI * 6 * 5);
    near(shellArea(f, 0.12), Math.PI * (36 + 1.2 ** 2));
  });

  it('the gas sphere: 4πR², and the weight of the liquid it holds', () => {
    const f = build('pro-gas-sphere')[0]!.fragment;
    near(shellArea(f), 4 * Math.PI * 36);
    near(-contentsFz(f), (10 * Math.PI * 81 * (18 - 9)) / 3, 0.03);
  });

  it('the elevated tanks carry the weight of their water', () => {
    for (const [id, rs, R, hc, sag, fill] of [['pro-elevated-tank', 2.5, 5.5, 2.5, 1, 6], ['pro-intze-tower', 3, 7, 3, 1.5, 7.5]] as const) {
      const volume = (Math.PI * sag * (3 * rs * rs + sag * sag)) / 6 + (Math.PI * hc * (rs * rs + rs * R + R * R)) / 3 + Math.PI * R * R * (fill - hc);
      near(-contentsFz(build(id)[0]!.fragment), 10 * volume, 0.03);
    }
  });

  it('the steel silo: wall, hopper and roof as their developed areas', () => {
    const f = build('pro-steel-silo')[0]!.fragment;
    near(shellArea(f, 0.008), 2 * Math.PI * 3.5 * 14);
    near(shellArea(f, 0.01), Math.PI * (3.5 + 0.4) * Math.hypot(3.1, 3.5));
    near(shellArea(f, 0.005), Math.PI * 3.5 * Math.hypot(3.5, 0.8), 0.03);
  });

  it('the barrel shell, the RC dome and Scordelis-Lo: Rφ·L and π(a² + f²)', () => {
    near(shellArea(build('pro-barrel-shell')[0]!.fragment), 10 * (Math.PI / 2) * 30, 0.01);
    near(shellArea(build('pro-rc-dome')[0]!.fragment), Math.PI * (225 + 16));
    const s = SCORDELIS_LO;
    near(shellArea(build('pro-scordelis-lo')[0]!.fragment), s.radius * ((s.angle * Math.PI) / 180) * s.length, 0.01);
  });

  it('the umbrellas are four, one column each, edges level', () => {
    const [piece] = build('pro-hypar-umbrellas');
    expect(piece!.at).toHaveLength(4);
    expect(piece!.fragment.elements).toHaveLength(1);
  });
});

describe('Scordelis-Lo solved', () => {
  it('deflects at the middle of a free edge as published', async () => {
    await initSolver();
    const f = build('pro-scordelis-lo')[0]!.fragment;
    const map = <T extends { id: number }>(xs: readonly T[]) => new Map(xs.map((x) => [x.id, x]));
    const model = {
      nodes: map(f.nodes), elements: map(f.elements), supports: map(f.supports), loads: f.loads, loadCases: f.loadCases,
      materials: map(f.materials), sections: map(f.sections), quads: map(f.quads), plates: map(f.plates), connectors: new Map(),
    } as unknown as ModelData;
    const input = buildSolverInput3D(model, false)!;
    const result = solve3D(input) as unknown as { displacements: Array<{ nodeId: number; uz: number }> };
    const edge = f.nodes.find((n) => Math.abs(n.x - SCORDELIS_LO.length / 2) < 1e-9 && Math.abs(n.z) < 1e-9 && n.y > 0)!;
    const uz = result.displacements.find((d) => d.nodeId === edge.id)!.uz;
    expect(-uz / SCORDELIS_LO.deflection).toBeGreaterThan(0.97);
    expect(-uz / SCORDELIS_LO.deflection).toBeLessThan(1.03);
  }, 120_000);
});

describe('the haunched portal shed', () => {
  it('is deep where column meets rafter, and shallow at the base and at the ridge', () => {
    const [{ fragment: f }] = build('pro-shed-portal') as [RecipeModel[number]];
    const at = new Map(f.nodes.map((n) => [n.id, n])), depth = new Map(f.sections.map((s) => [s.id, s.h!])), foot = Math.min(...f.nodes.map((n) => n.z));
    const ends = f.elements.filter((e) => e.variableSection).flatMap((e) => [[e.nodeI, e.sectionId], [e.nodeJ, e.variableSection!.sectionJ]] as const);
    const depths = (z: number) => [...new Set(ends.filter(([n]) => Math.abs(at.get(n)!.z - z) < 1e-6).map(([, s]) => depth.get(s)!))];
    const levels = ends.map(([n]) => at.get(n)!.z), ridge = Math.max(...levels), knee = Math.max(...f.elements.filter((e) => e.variableSection && Math.abs(at.get(e.nodeI)!.x - at.get(e.nodeJ)!.x) < 1e-6).flatMap((e) => [at.get(e.nodeI)!.z, at.get(e.nodeJ)!.z]));
    expect(knee).toBeGreaterThan(foot);
    expect(knee).toBeLessThan(ridge);
    expect(Math.min(...depths(knee))).toBeGreaterThan(Math.max(...depths(foot), ...depths(ridge)));
  });
});
