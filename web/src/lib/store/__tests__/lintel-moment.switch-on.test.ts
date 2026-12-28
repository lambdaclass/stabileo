import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { wallDemands } from '../../rc-sheets/demands';
import type { AnalysisResults3D } from '../../engine/types-3d';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false; });

const DOOR = { u0: 1.5, u1: 3, z1: 2 }, H = 3, L = 4.5;

/** Two piers joined by the lintel over a door, pushed along the wall at its top. */
function coupled(o: { deep: number; across?: number; heading?: number; reversed?: boolean; lift?: number }) {
  const { deep, across = 3, heading = 0, reversed = false, lift = 0 } = o, c = Math.cos((heading * Math.PI) / 180), s = Math.sin((heading * Math.PI) / 180);
  modelStore.addMaterial({ name: 'H-30', e: 30000, nu: 0.2, rho: 25, fy: 0 });
  const us = [0, 0.5, 1, ...Array.from({ length: across + 1 }, (_, i) => DOOR.u0 + ((DOOR.u1 - DOOR.u0) * i) / across), 3.5, 4, 4.5];
  const zs = [0, 0.5, 1, 1.5, ...Array.from({ length: deep + 1 }, (_, i) => DOOR.z1 + ((H - DOOR.z1) * i) / deep)];
  const at = new Map<string, number>(), node = (i: number, j: number) => {
    const k = `${i},${j}`; if (!at.has(k)) at.set(k, modelStore.addNode(c * us[i]!, s * us[i]!, zs[j]!)); return at.get(k)!;
  };
  const quads: number[] = [];
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    if (us[i]! > DOOR.u0 - 1e-6 && us[i + 1]! < DOOR.u1 + 1e-6 && zs[j + 1]! < DOOR.z1 + 1e-6) continue;
    const q = [node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)];
    quads.push(modelStore.addQuad((reversed ? q.reverse() : q) as [number, number, number, number], 1, 0.2));
  }
  const base = us.flatMap((u, i) => (at.has(`${i},0`) ? [at.get(`${i},0`)!] : []));
  for (const n of base) modelStore.addSupport(n, 'fixed3d');
  for (const i of [0, us.length - 1]) modelStore.addNodalLoad3D(node(i, zs.length - 1), 50 * c, 50 * s, lift, 0, 0, 0);
  const result = modelStore.solve3D(false, false, true);
  if (!result || typeof result === 'string') throw new Error(String(result));
  const nodes = new Map([...modelStore.nodes.values()].map((n) => [n.id, { id: n.id, x: n.x, y: n.y, z: n.z ?? 0 }]));
  const walls = wallDemands({
    nodes, elements: new Map(), sections: new Map(), supportNodes: new Set(base),
    shells: { nodes, quads: new Map(quads.map((q) => [q, { id: q, nodes: modelStore.quads.get(q)!.nodes, thickness: 0.2 }])) }, sets: [{ name: 'U', result: result as AnalysisResults3D }],
    groups: [{ id: 1, name: 'W', kind: 'wall', elements: [], plates: [], quads }],
  } as never);
  const lintel = walls.flatMap((w) => w.lintels ?? [])[0]!;
  return { lintel, k: lintel.combos[0]! };
}

describe('a lintel\'s moments at the edges of its opening', () => {
  for (const [deep, across] of [[2, 1], [2, 3], [4, 3], [8, 12]] as const) for (const heading of [0, 180]) for (const reversed of [false, true]) it(`differ by its shear times its span: ${deep} shells deep, ${across} across, ${heading}°, ${reversed}`, () => {
    const { lintel, k } = coupled({ deep, across, heading, reversed });
    if (process.env.SHOW) console.log('L', deep, across, heading, reversed, 'V', k.vStart.toFixed(2), k.vEnd.toFixed(2), 'M', k.mStart.toFixed(2), k.mSpan?.toFixed(2), k.mEnd.toFixed(2), 'VL', (Math.abs(k.vStart) * lintel.span).toFixed(2));
    expect(Math.abs(k.mEnd - k.mStart) / (Math.abs(k.vStart) * lintel.span)).toBeGreaterThan(0.98);
    expect(Math.abs(k.mEnd - k.mStart) / (Math.abs(k.vStart) * lintel.span)).toBeLessThan(1.02);
    expect(k.mStart / k.mEnd).toBeCloseTo(-1, 6);
    expect(Math.sign(k.mStart), 'pushed towards its end, a lintel sags at the start of its span').toBe(heading ? -1 : 1);
    expect(lintel.depthElements).toBe(deep);
  });

  it('say so when one shell over its depth leaves them unread', () => { expect(coupled({ deep: 1 }).lintel.depthElements).toBe(1); });
});
