import { beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { eccentricShear } from '../../engine/detailing/punching-moment';
import { punchingDemands } from '../../rc-sheets/demands';
import type { SlabColumnJoint } from '../../rc-sheets/slab-punching';
import { publishCombinations3D } from '../active-results';
import { collectSlabColumns } from '../detailing-footing-inputs';
import { actedNodes } from '../acted-nodes';
import { modelStore, resultsStore, uiStore } from '..';

beforeAll(async () => { await wasmSolver.initSolver(); });

/** A slab 3 m × 2 m cantilevered from one column standing at the middle of its short edge: statics alone says what the joint takes. */
function cantilever(o: { way: readonly [number, number]; reversed?: boolean; roll?: number; storey?: boolean; at?: (head: number, member: (other: number) => number) => void }) {
  modelStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  const material = modelStore.addMaterial({ name: 'H-30', e: 25740, nu: 0.2, rho: 0, fy: 420, fc: 30 });
  const section = modelStore.addSection({ name: '30×50', a: 0.15, iz: 0.003125, iy: 0.001125, j: 0.0028, b: 0.3, h: 0.5 });
  const base = modelStore.addNode(0, 0, 0), head = modelStore.addNode(0, 0, 3), columns: number[] = [];
  modelStore.addSupport(base, 'fixed3d');
  const column = (low: number, high: number) => {
    const id = o.reversed ? modelStore.addElement(high, low, 'frame') : modelStore.addElement(low, high, 'frame');
    modelStore.updateElementSection(id, section); modelStore.updateElementMaterial(id, material);
    if (o.roll) modelStore.elements.set(id, { ...modelStore.elements.get(id)!, rollAngle: o.roll });
    columns.push(id);
  };
  column(base, head);
  if (o.storey) column(head, modelStore.addNode(0, 0, 6));
  const [ux, uy] = o.way, grid = [0, 1, 2, 3].map((a) => [-1, 0, 1].map((b) => (a === 0 && b === 0 ? head : modelStore.addNode(a * ux - b * uy, a * uy + b * ux, 3))));
  for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) modelStore.addSurfaceLoad3D(modelStore.addQuad([grid[a]![b]!, grid[a + 1]![b]!, grid[a + 1]![b + 1]!, grid[a]![b + 1]!], material, 0.3), 10, 1);
  o.at?.(head, (other) => {
    modelStore.addSupport(other, 'fixed3d');
    const id = modelStore.addElement(head, other, 'truss');
    modelStore.updateElementSection(id, section); modelStore.updateElementMaterial(id, material);
    return id;
  });
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  const combos = modelStore.solveCombinations3D(false, false, true) as { perCombo: Map<number, unknown> };
  publishCombinations3D(combos as never);
  const floor = collectSlabColumns().get(head)!;
  const sheet = punchingDemands({
    nodes: modelStore.nodes, elements: modelStore.elements, sections: modelStore.sections, supportNodes: new Set([base]), actedNodes: actedNodes(), shells: { nodes: modelStore.nodes, quads: modelStore.quads },
    groups: [{ id: 1, name: 'C1', kind: 'column', elements: columns, quads: [], plates: [] }], sets: [...combos.perCombo].map(([id, result]) => ({ name: String(id), result })),
  } as never)[0]!.joint;
  return { floor, sheet };
}
const floorNode = (head: number) => [...modelStore.nodes.values()].find((n) => n.z === 3 && n.id !== head)!.id;
const resultantOf = (j: SlabColumnJoint) => j.forces.map((f) => { const v = f.axialBelow! - (f.axialAbove ?? 0); return { v, x: -f.unbalancedMomentY / v, y: f.unbalancedMomentX / v }; }).filter((r) => r.v > 1);

describe('the slab acts on the column from where its load is', () => {
  it.each([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)('towards (%s, %s), however the column is drawn or turned', (ux, uy) => {
    for (const reversed of [false, true]) for (const roll of [0, 90]) for (const storey of [false, true]) {
      const { floor, sheet } = cantilever({ way: [ux, uy], reversed, roll, storey });
      for (const j of [floor, sheet]) {
        expect(j.alone).toBe(true);
        const all = resultantOf(j);
        expect(all.length).toBeGreaterThan(0);
        for (const r of all) { expect(r.x).toBeCloseTo(1.5 * ux, 4); expect(r.y).toBeCloseTo(1.5 * uy, 4); }
      }
    }
  });

  it.each<[string, (head: number, truss: (other: number) => number) => void]>([
    ['a moment applied there', (head) => modelStore.addNodalLoad3D(head, 0, 0, 0, 5, 0, 0, 1)],
    ['a vertical load applied there', (head) => modelStore.addNodalLoad3D(head, 0, 0, -20, 0, 0, 0, 1)],
    ['a diagonal', (_, truss) => truss(modelStore.addNode(-3, 0, 0))],
    ['a tie', (_, truss) => truss(modelStore.addNode(-3, 0, 3))],
    ['an upright diaphragm it drags', (head) => modelStore.addConstraint({ type: 'diaphragm', masterNode: floorNode(head), slaveNodes: [head], plane: 'XZ' })],
    ['a connector', (head) => { const far = modelStore.addNode(-3, 0, 3); modelStore.addSupport(far, 'fixed3d'); modelStore.addConnector({ nodeI: far, nodeJ: head, kShear: 100 }); }],
  ])('does not take the sense for known with %s', (_, at) => {
    const { floor, sheet } = cantilever({ way: [1, 0], at });
    expect(floor.alone).toBeUndefined();
    expect(sheet.alone).toBeUndefined();
  });

  it('still takes it for known on a floor held as a level diaphragm', () => {
    const { floor, sheet } = cantilever({ way: [1, 0], at: (head) => modelStore.addConstraint({ type: 'diaphragm', masterNode: head, slaveNodes: [floorNode(head)] }) });
    expect(floor.alone).toBe(true);
    expect(sheet.alone).toBe(true);
  });
});

describe('eccentricShear with the slab\'s resultant', () => {
  const base = { b: 0.35, h: 0.5, d: 0.17, position: 'corner' as const, open: { nx: 0.05, ny: 0.1 }, Vu: 90, Mx: 0, My: 0 };
  const at = (x: number, y: number, inside = 0) => eccentricShear({ ...base, resultant: { x: base.Vu * x, y: base.Vu * y, inside } });

  it('is the plain shear where the load acts through the centroid of the section', () => {
    const g = at(0, 0).geometry, r = at(g.cx, g.cy);
    expect(r.vMomentX).toBeCloseTo(0, 12);
    expect(r.vMomentY).toBeCloseTo(0, 12);
    expect(r.vu).toBeCloseTo(base.Vu / (g.bo * base.d) / 1000, 12);
  });

  it('grows both ways from there, and never past both moments added in the worse sense', () => {
    const g = at(0, 0).geometry;
    for (let s = -0.6; s <= 0.6; s += 0.05) {
      const x = g.cx + s, y = g.cy + s / 2, added = eccentricShear({ ...base, Mx: base.Vu * y, My: base.Vu * x });
      expect(at(x, y).vu).toBeLessThanOrEqual(added.vu + 1e-12);
      expect(at(x, y).vu).toBeGreaterThanOrEqual(at(g.cx, g.cy).vu - 1e-12);
      expect(at(g.cx + 1.5 * s, g.cy + 0.75 * s).vu).toBeGreaterThanOrEqual(at(x, y).vu - 1e-12);
    }
  });

  it('adds up to its parts, and gives an interior column what it had', () => {
    const r = at(0.3, 0.2);
    expect(Math.abs(r.vDirect + r.vMomentX + r.vMomentY)).toBeCloseTo(r.vu, 12);
    const inner = { b: 0.35, h: 0.5, d: 0.17, position: 'interior' as const, Vu: 90, Mx: 12, My: -20 };
    expect(eccentricShear({ ...inner, resultant: { x: 20, y: 12, inside: 0 } }).vu).toBeCloseTo(eccentricShear(inner).vu, 12);
  });

  it('takes the load inside the section off where it lies', () => {
    const g = at(0, 0).geometry, q = 8, mid = [(-0.05 + g.b1x - 0.05) / 2, (-0.1 + g.b2y - 0.1) / 2] as const;
    const whole = base.Vu + q, r = eccentricShear({ ...base, resultant: { x: base.Vu * g.cx + q * mid[0], y: base.Vu * g.cy + q * mid[1], inside: q } });
    expect(r.vMomentX).toBeCloseTo(0, 12);
    expect(r.vMomentY).toBeCloseTo(0, 12);
    expect(whole).toBeGreaterThan(base.Vu);
  });
});
