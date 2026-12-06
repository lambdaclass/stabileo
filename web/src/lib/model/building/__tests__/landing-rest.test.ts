import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { historyStore, modelStore } from '../../../store';
import * as wasmSolver from '../../../engine/wasm-solver';
import type { Level } from '../../grid';
import { layoutCirculation, type CirculationSpec } from '../circulation';
import { placeCirculation, storedCirculations } from '../circulation-on-plan';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { placeWallOnPlan } from '../wall-on-plan';
import { landingRestSides, type LandingRest } from '../landing-rest';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
/** A U stair in a 4.5 × 2.9 m well: up along y = 0.6, the half landing at x 3–4.2, back along y = 2. */
const U: CirculationSpec = { path: [{ x: 0, y: 0.6 }, { x: 3.6, y: 0.6 }, { x: 3.6, y: 2 }, { x: 0, y: 2 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
const corners: Array<[number, number]> = [[-0.15, -0.15], [4.35, -0.15], [4.35, 2.75], [-0.15, 2.75]];

/** The well: a column at each corner, fixed at the foot, and beams round it at both levels. */
function well() {
  for (const [x, y] of corners) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
  for (const level of levels) corners.forEach(([x, y], i) => {
    const [x2, y2] = corners[(i + 1) % 4]!;
    placeBeamOnPlan({ a: { x, y }, b: { x: x2, y: y2 }, width: 0.2, height: 0.5, level, materialId: 1, axisZ: -0.25 });
  });
}

/** The stair placed with its landing resting as said: the landing's largest sag under self weight, m, and its nodes. */
function sag(rest: LandingRest): { sag: number; landing: number[]; r: ReturnType<typeof placeCirculation> } {
  const r = placeCirculation(U, layoutCirculation(U), { materialId: 1, waist: 0.15, landing: rest });
  const g = modelStore.model.groups.get(r.groupId!)!;
  const nodes = [...new Set((g.members.quads ?? []).flatMap((q) => modelStore.quads.get(q)!.nodes))];
  const zL = placedLanding(r.groupId!);
  const landing = nodes.filter((n) => Math.abs((modelStore.nodes.get(n)!.z ?? 0) - zL) < 1e-6);
  const res = modelStore.solve3D(true, false, true);
  if (!res || typeof res === 'string') throw new Error(String(res));
  const uz = new Map(res.displacements.map((d) => [d.nodeId, d.uz]));
  return { sag: Math.max(...landing.map((n) => -(uz.get(n) ?? 0))), landing, r };
}

/** The landing's height as the stair was placed, its ends carried to the beams. */
const placedLanding = (id: number) => storedCirculations().find((c) => c.id === id)!.layout.landings[0]!.z;

describe('a stair landing resting on the well', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('a U stair\'s half landing rests on its outer side, square to the flights', () => {
    const sides = landingRestSides(layoutCirculation(U), 0, U.width);
    expect(sides).toHaveLength(1);
    expect(sides[0]!.every((p) => Math.abs(p.x - 4.2) < 1e-9)).toBe(true);
    const L = layoutCirculation({ ...U, path: [{ x: 0, y: 0.6 }, { x: 3.6, y: 0.6 }, { x: 3.6, y: 4 }] });
    expect(landingRestSides(L, 0, U.width), 'a square turn: its two outer sides').toHaveLength(2);
  });

  it('free, on a beam at its height, or on a wall of the well: the stair is borne at its foot and head, and the landing sags much less when it rests', () => {
    well();
    const free = sag('free');
    modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels });
    well();
    const beam = sag('beam');
    expect(beam.r.landing).toMatchObject({ sides: 1, beams: 1, refused: [] });
    const columns = [...modelStore.elements.values()].filter((e) => { const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!; return Math.hypot(a.x - b.x, a.y - b.y) < 1e-6; });
    const zL = placedLanding(beam.r.groupId!);
    expect(columns.filter((e) => [e.nodeI, e.nodeJ].some((n) => Math.abs((modelStore.nodes.get(n)!.z ?? 0) - zL) < 1e-6)).length, 'the two columns cut at the landing').toBe(4);
    modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels });
    well();
    const wall = sag('wall');
    expect(wall.r.landing).toMatchObject({ sides: 1, walls: 1, refused: [] });
    const wallNodes = new Set([...modelStore.quads.values()].filter((q) => q.nodes.every((n) => Math.abs(modelStore.nodes.get(n)!.x - 4.2) < 1e-6)).flatMap((q) => q.nodes));
    expect(wall.landing.filter((n) => Math.abs(modelStore.nodes.get(n)!.x - 4.2) < 1e-6).every((n) => wallNodes.has(n)), 'the landing shares the wall\'s nodes').toBe(true);
    expect(beam.sag).toBeLessThan(free.sag / 2);
    expect(wall.sag).toBeLessThan(free.sag / 2);
  });

  it('on the wall already standing along it, a little beside its edge: linked across, the wall meshed again to meet it', () => {
    well();
    placeWallOnPlan({ a: { x: 4.3, y: -0.15 }, b: { x: 4.3, y: 2.75 }, thickness: 0.2, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 0.5, typology: 'concrete', fixBase: true });
    const walls = () => [...modelStore.model.groups.values()].filter((g) => (g.data as { kind?: string }).kind === 'wall').length;
    expect(walls()).toBe(1);
    const free = (() => { const r = sag('wall'); return r; })();
    expect(free.r.landing).toMatchObject({ sides: 1, walls: 0, refused: [] });
    expect(walls(), 'no second wall').toBe(1);
    const links = modelStore.constraints.filter((c) => c.type === 'rigidLink' && free.landing.includes((c as { slaveNode: number }).slaveNode));
    expect(links.length).toBeGreaterThanOrEqual(2);
    expect(free.sag).toBeLessThan(0.002);
  });
});
