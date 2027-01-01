import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { wallDemands } from '../../rc-sheets/demands';
import { runFloorDesign } from '../../engine/detailing/run-floor-design';
import type { AnalysisResults3D } from '../../engine/types-3d';

const L = 4, H = 3, V = 60, N = 120, M = V * H;

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false; });

/** A wall fixed at its base, loaded evenly along its top with V along it and N down; its heading in plan, its shells along and up, and which way each shell is numbered. */
function cantilever(o: { heading?: number; along?: number; up?: number; reversed?: boolean; turned?: boolean; push?: 1 | -1; soft?: { moment: number; shear: number } }) {
  const { heading = 0, along = 4, up = 3, reversed = false, turned = false, push = 1 } = o, c = Math.cos((heading * Math.PI) / 180), s = Math.sin((heading * Math.PI) / 180);
  modelStore.addMaterial({ name: 'H-30', e: 30000, nu: 0.2, rho: 25, fy: 0 });
  const id = Array.from({ length: along + 1 }, (_, i) => Array.from({ length: up + 1 }, (_, j) => modelStore.addNode((c * L * i) / along, (s * L * i) / along, (H * j) / up)));
  const quads: number[] = [];
  for (let i = 0; i < along; i++) for (let j = 0; j < up; j++) {
    const q = [id[i]![j]!, id[i + 1]![j]!, id[i + 1]![j + 1]!, id[i]![j + 1]!];
    if (turned) q.push(q.shift()!);
    quads.push(modelStore.addQuad((reversed ? q.reverse() : q) as [number, number, number, number], 1, 0.2));
  }
  const base = id.map((col) => col[0]!);
  for (const n of base) modelStore.addSupport(n, 'fixed3d');
  id.forEach((col, i) => { const share = (i === 0 || i === along ? 0.5 : 1) / along; modelStore.addNodalLoad3D(col[up]!, push * V * share * c, push * V * share * s, -N * share, 0, 0, 0); });
  const result = modelStore.solve3D(false, false, true);
  if (!result || typeof result === 'string') throw new Error(String(result));
  const nodes = new Map([...modelStore.nodes.values()].map((n) => [n.id, { id: n.id, x: n.x, y: n.y, z: n.z ?? 0 }]));
  const [wall] = wallDemands({
    nodes, elements: new Map(), sections: new Map(), supportNodes: new Set(base),
    shells: { nodes, quads: new Map(quads.map((q) => [q, { id: q, nodes: modelStore.quads.get(q)!.nodes, thickness: 0.2 }])) }, sets: [{ name: 'U', result: result as AnalysisResults3D, seismic: !!o.soft }],
    softStorey: () => o.soft ?? null,
    groups: [{ id: 1, name: 'W', kind: 'wall', elements: [], plates: [], quads }],
  } as never);
  const k = wall!.combos[0]!, g = k.global!;
  const desk = runFloorDesign({
    nodes, shells: quads.map((q) => ({ id: q, nodes: [...modelStore.quads.get(q)!.nodes], materialId: 1, thickness: 0.2 })), stresses: (result as AnalysisResults3D).quadStresses!,
    factoredAreaLoad: new Map(), fc: 30, fy: 420, cover: 0.025, maxAggregateSizeMm: 20, wallBarDiameterMm: 12, edition: '2025', verifierId: 'cirsoc201.provided.v2.2025',
    demandRevision: 1, seismicRequired: false, membersVerified: true, revisions: { analysis: 1, loads: 1, regulation: 1 }, regulationIds: ['cirsoc-201'],
  } as never).walls;
  return { ...k, desk: desk.map((w) => ({ pu: w.axialFlexure.pu, mu: w.axialFlexure.mu, vu: w.shear.vu })), ownMoment: g.mx * s - g.my * c - (g.n * L) / 2 };
}

describe('the moment in the plane of a concrete wall, at its base', () => {
  for (const heading of [0, 30, 90, 180, 270]) for (const reversed of [false, true]) for (const push of [1, -1] as const) it(`is the load's times its height at ${heading}°, shells ${reversed ? 'reversed' : 'as drawn'}, pushed ${push > 0 ? 'on' : 'back'}`, () => {
    const w = cantilever({ heading, reversed, push });
    if (process.env.SHOW) console.log(heading, reversed, push, w.pu.toFixed(1), w.vu.toFixed(1), w.mu.toFixed(1), w.ownMoment.toFixed(1));
    expect(w.pu).toBeCloseTo(N, 0);
    expect(w.vu / V).toBeCloseTo(1, 2);
    expect(w.mu / M).toBeGreaterThan(0.98);
    expect(w.mu / M).toBeLessThan(1.02);
    expect(Math.abs(w.ownMoment) / M).toBeGreaterThan(0.98);
    expect(Math.abs(w.ownMoment) / M).toBeLessThan(1.02);
    expect(w.desk).toHaveLength(1);
    expect(w.desk[0]!.pu).toBeCloseTo(w.pu, 6);
    expect(w.desk[0]!.vu).toBeCloseTo(w.vu, 6);
    expect(w.desk[0]!.mu, 'the design desk reads the same moment').toBeCloseTo(w.mu, 6);
  });

  it('does not depend on the corner each shell is numbered from', () => {
    const w = cantilever({ turned: true });
    if (process.env.SHOW) console.log(0, 'turned', w.mu.toFixed(1), JSON.stringify(w.desk));
    expect(w.mu / M).toBeGreaterThan(0.98);
    expect(w.desk[0]!.mu).toBeCloseTo(w.mu, 6);
  });

  for (const [along, up] of [[2, 2], [3, 3], [8, 6]] as const) it(`does not depend on the mesh: ${along} by ${up} shells`, () => {
    const w = cantilever({ along, up });
    if (process.env.SHOW) console.log(along, up, w.mu.toFixed(1), w.ownMoment.toFixed(1));
    expect(w.mu / M).toBeGreaterThan(0.97);
    expect(w.mu / M).toBeLessThan(1.02);
  });

  it('on a soft storey the whole moment is multiplied, with the part inside the shells, and the axial force is not', () => {
    const plain = cantilever({ heading: 30 });
    modelStore.clear();
    const soft = cantilever({ heading: 30, soft: { moment: 1.5, shear: 1.8 } });
    expect(soft.mu / M).toBeGreaterThan(1.5 * 0.98);
    expect(soft.mu).toBeCloseTo(1.5 * plain.mu, 6);
    expect(soft.vu).toBeCloseTo(1.8 * plain.vu, 6);
    expect(soft.global!.mx).toBeCloseTo(1.5 * plain.global!.mx, 6);
    expect(soft.pu).toBeCloseTo(plain.pu, 6);
  });
});
