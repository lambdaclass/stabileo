import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { placeMembers } from '../member-positions';
import { setColumnFixedPoint, setEdgesFlush, setLevelReference } from '../placement';
import { stackKey } from '../../rc-sheets/fixed-points';
import { createPlate, preparePlatesForAnalysis } from '../physical-plates';
import { meshBeforeAnalysis } from '../mesh-policy.svelte';
import { initSolver } from '../../engine/wasm-solver';
import type { BeamLevel } from '../../model/element-3d-metadata';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear(); });

function floor() {
  const concrete = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 25, fy: 25, fc: 25 } as never);
  const rect = (b: number, h: number) => modelStore.addSection({ name: `${b}×${h}`, a: b * h, iy: b * h ** 3 / 12, iz: h * b ** 3 / 12, j: 0.002, b, h, shape: 'rect' } as never);
  const col = rect(0.3, 0.3), bm = rect(0.2, 0.5), xy: Array<[number, number]> = [[0, 0], [5, 0], [5, 4], [0, 4]];
  const base = xy.map(([x, y]) => modelStore.addNode(x, y, 0)), top = xy.map(([x, y]) => modelStore.addNode(x, y, 3));
  const member = (i: number, j: number, section: number) => { const e = modelStore.addElement(i, j, 'frame'); modelStore.updateElement(e, { sectionId: section, materialId: concrete }); return e; };
  base.forEach((b, k) => { modelStore.addSupport(b, 'fixed3d'); member(b, top[k]!, col); });
  const beams = top.map((n, k) => member(n, top[(k + 1) % 4]!, bm));
  createPlate({ outline: top, materialId: concrete, thickness: 0.15 });
  return { beams };
}
const at = (id: number) => { const o = modelStore.elements.get(id)!.offset?.i; return [o?.x ?? 0, o?.y ?? 0, o?.z ?? 0]; };
const near = (got: number[], want: number[]) => want.forEach((w, k) => expect(got[k], `component ${k} of ${got.join(', ')}`).toBeCloseTo(w, 9));

describe('a beam placed on its own under a project that places the rest', () => {
  it('keeps its height through every change of the level reference, read from where the slab went', () => {
    const { beams } = floor();
    placeMembers([beams[0]!], { level: 'upturned' });
    setLevelReference('slabTop');
    near(at(beams[0]!), [0, 0, -0.15 + 0.25]);
    near(at(beams[1]!), [0, 0, -0.25]);
    setLevelReference('slabAxis');
    near(at(beams[0]!), [0, 0, -0.075 + 0.25]);
    near(at(beams[1]!), [0, 0, 0.075 - 0.25]);
  });

  it('follows the project in what it does not say, and goes back to it when nothing is said', () => {
    const { beams } = floor();
    setLevelReference('slabTop');
    setEdgesFlush(true);
    near(at(beams[0]!), [0, 0.1, -0.25]);
    placeMembers([beams[0]!], { level: 'under' });
    near(at(beams[0]!), [0, 0.1, -0.15 - 0.25]);
    placeMembers([beams[0]!], { level: null });
    near(at(beams[0]!), [0, 0.1, -0.25]);
    setEdgesFlush(false);
    placeMembers([beams[0]!], { face: [0, 1, 0] });
    near(at(beams[0]!), [0, 0.05, -0.25]);
  });

  it('let go of its face, goes back to the edge the project puts it on, with a height of its own or without', () => {
    const { beams } = floor(), [first, second] = [beams[0]!, beams[2]!];
    setLevelReference('slabTop');
    setEdgesFlush(true);
    for (const level of [undefined, 'under'] as const) {
      placeMembers([first], { face: [0, 1, 0], ...(level ? { level } : {}) });
      near(at(first), [0, 0.15 + 0.15 - 0.1, level ? -0.4 : -0.25]);
      placeMembers([first], { face: null });
      near(at(first), [0, 0.1, level ? -0.4 : -0.25]);
    }
    placeMembers([first], { level: null });
    near(at(first), [0, 0.1, -0.25]);
    near(at(second), [0, -0.1, -0.25]);
    expect(modelStore.elements.get(first)!.place).toBeUndefined();
  });

  it('follows a column moved to another fixed point', () => {
    const { beams } = floor();
    placeMembers([beams[0]!], { face: [0, 1, 0] });
    setColumnFixedPoint(stackKey([0, 0]), 'py');
    const moved = at(beams[0]!)[1]!;
    setColumnFixedPoint(stackKey([0, 0]), 'ny');
    expect(moved).toBeCloseTo(0.05 - 0.15, 9);
    expect(at(beams[0]!)[1]).toBeCloseTo(0.05 + 0.15, 9);
  });
});

describe('a beam and its slab, solved', () => {
  const L = 6, b = 0.2, h = 0.5, t = 0.15, half = 0.3, E = 25e6, w = 20;
  /** Deflection at mid-span, m, of a simply supported beam with 0.30 m of slab on each side and its height. */
  function sag(level: BeamLevel): number {
    modelStore.clear();
    const concrete = modelStore.addMaterial({ name: 'C', e: E / 1000, nu: 0, rho: 0, fy: 25, fc: 25 } as never);
    const section = modelStore.addSection({ name: 'beam', a: b * h, iy: b * h ** 3 / 12, iz: h * b ** 3 / 12, j: 0.002, b, h, shape: 'rect' } as never);
    const line = [0, L / 2, L].map((x) => modelStore.addNode(x, 0, 3));
    for (const side of [1, -1]) {
      const far = [L, 0].map((x) => modelStore.addNode(x, side * half, 3));
      createPlate({ outline: [...line, ...far], materialId: concrete, thickness: t });
    }
    const beams = [0, 1].map((k) => { const e = modelStore.addElement(line[k]!, line[k + 1]!, 'frame'); modelStore.updateElement(e, { sectionId: section, materialId: concrete }); modelStore.addDistributedLoad3D(e, 0, 0, -w, -w, undefined, undefined, 1); return e; });
    modelStore.addSupport(line[0]!, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: true } });
    modelStore.addSupport(line[2]!, 'custom3d', undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: false, rz: true } });
    placeMembers(beams, { level });
    meshBeforeAnalysis.value = true;
    expect(preparePlatesForAnalysis().ok).toBe(true);
    const r = modelStore.solve3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    return -r.displacements.find((d) => d.nodeId === line[1])!.uz;
  }
  const own = b * h ** 3 / 12 + 2 * half * t ** 3 / 12, Ab = b * h, As = 2 * half * t;
  const apart: Record<BeamLevel, number> = { flush: (h - t) / 2, under: (h + t) / 2, upturned: (h - t) / 2, centred: 0 };

  it.each(Object.entries(apart) as Array<[BeamLevel, number]>)('%s, it is as stiff as the two joined at that distance', (level, d) => {
    const inertia = own + Ab * As / (Ab + As) * d ** 2;
    expect(Math.abs(sag(level) / (5 * w * L ** 4 / (384 * E * inertia)) - 1)).toBeLessThan(0.03);
  }, 60_000);
});
