import { beforeAll, beforeEach, describe, it, expect } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import { saveEntry } from '../special-elements';
import { hssJointChecks, hssJointGeometry, worstRows } from '../special-connections';
import { tubeLoadChecks } from '../tube-loads';
import type { CheckRow } from '../../design-contract';
import * as wasmSolver from '../../engine/wasm-solver';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

const pipe = (D: number, t: number) => { const d = D - 2 * t, I = (Math.PI / 64) * (D ** 4 - d ** 4); return { name: `CHS ${D * 1000}×${t * 1000}`, a: (Math.PI / 4) * (D * D - d * d), iy: I, iz: I, j: 2 * I, h: D, b: D, t, tw: t, tf: t, shape: 'CHS' }; };
const box = (b: number, h: number, t: number) => ({ name: `RHS ${h * 1000}×${b * 1000}×${t * 1000}`, a: b * h - (b - 2 * t) * (h - 2 * t), iy: (b * h ** 3 - (b - 2 * t) * (h - 2 * t) ** 3) / 12, iz: (h * b ** 3 - (h - 2 * t) * (b - 2 * t) ** 3) / 12, j: 1e-6, h, b, t, tw: t, tf: t, shape: 'RHS' });
let steel = 0;
const node = (x: number, y: number, z: number) => modelStore.addNode(x, y, z);
const bar = (a: number, b: number, sectionId: number) => { const id = modelStore.addElement(a, b, 'frame'); modelStore.updateElement(id, { materialId: steel, sectionId }); return id; };
const solve = () => {
  const c = modelStore.solveCombinations3D(true, false, true);
  if (!c || typeof c === 'string') throw new Error(String(c));
  resultsStore.setCombinationResults3D(c.perCase, c.perCombo, c.envelope);
};

beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  steel = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 240, fu: 370 } as never);
});

/** A Warren truss in the plane of `up`, loaded at a top node; returns the K joint at mid-span. */
function truss(chord: object, web: object, up: 'z' | 'y' = 'z', load = -60): number {
  const c = modelStore.addSection(chord as never), w = modelStore.addSection(web as never);
  const n = (x: number, v: number) => (up === 'z' ? node(x, 0, v) : node(x, v, 0));
  const b0 = n(0, 0), b1 = n(2, 0), b2 = n(4, 0), t0 = n(1, 1.2), t1 = n(3, 1.2);
  bar(b0, b1, c); bar(b1, b2, c); bar(t0, t1, c); bar(b0, t0, w); bar(t0, b1, w); bar(b1, t1, w); bar(t1, b2, w);
  modelStore.addSupport(b0, 'fixed3d' as never); modelStore.addSupport(b2, 'fixed3d' as never);
  modelStore.addNodalLoad3D(t0, 0, up === 'y' ? load : 0, up === 'z' ? load : 0, 0, 0, 0, 1);
  return b1;
}

describe('tubular joints as the analysis loads them', () => {
  const ratio = (r: number, extra: Partial<CheckRow> = {}): CheckRow => ({ code: 'x', title: 'a', titleKey: 'a', clause: '1', inputs: [], ratio: r, status: r > 1 ? 'fail' : 'ok', ...extra });

  it('each row keeps its worst combination, and one outside the tables answers for the joint', () => {
    const rows = worstRows([{ name: 'A', rows: [ratio(0.9), ratio(0.2)] }, { name: 'B', rows: [ratio(0.4), ratio(1.3)] }]);
    expect(rows.map((r) => [r.ratio, r.combination])).toEqual([[0.9, 'A'], [1.3, 'B']]);
    const out = worstRows([{ name: 'A', rows: [ratio(0.9)] }, { name: 'B', rows: [ratio(0, { ratio: null, status: 'unsupported' })] }]);
    expect(out.map((r) => [r.status, r.combination])).toEqual([['unsupported', 'B']]);
  });

  it('the combination with less force in the branches still counts, and the chord’s moment with it', () => {
    const at = truss(pipe(0.1683, 0.008), pipe(0.0603, 0.004));
    modelStore.addCombination('Down', [{ caseId: 1, factor: 1.4 }]);
    modelStore.addCombination('Up', [{ caseId: 1, factor: -1.3 }]);
    solve();
    saveEntry('hss', { id: 'h1', nodeId: at });
    const [c] = hssJointChecks();
    expect(c!.input!.chordForce!.M).toBeLessThan(0);
    expect(c!.rows[0]!.status).toBe('ok');
    const face = c!.rows.filter((r) => r.titleKey === 'check.hss.plastification');
    expect(face).toHaveLength(2);
    for (const r of face) expect(r.combination).toBeTruthy();
  });

  it('a chord laid flat gives its width across the plane of the truss', () => {
    const at = truss(box(0.1, 0.2, 0.008), box(0.06, 0.06, 0.004), 'y');
    solve();
    saveEntry('hss', { id: 'h1', nodeId: at });
    const [c] = hssJointChecks();
    expect([c!.input!.chord.B, c!.input!.chord.H]).toEqual([200, 100]);
  });

  it('branches in two planes, or a tube turned about its axis, are not read as a plane joint', () => {
    const chord = modelStore.addSection(pipe(0.1683, 0.008) as never), web = modelStore.addSection(pipe(0.0603, 0.004) as never);
    const o = node(0, 0, 0);
    bar(node(-2, 0, 0), o, chord); bar(o, node(2, 0, 0), chord); bar(o, node(1, 0, 1), web); bar(o, node(-1, 1, 0), web);
    expect(hssJointGeometry(o)!.outside).toBe('planes');
    saveEntry('hss', { id: 'h1', nodeId: o });
    expect(hssJointChecks()[0]!.rows.map((r) => r.status)).toEqual(['notVerified']);

    modelStore.clear();
    const at = truss(box(0.1, 0.1, 0.006), box(0.05, 0.05, 0.004));
    expect(hssJointGeometry(at)!.outside).toBeUndefined();
    modelStore.updateElement([...modelStore.elements.keys()][0]!, { rollAngle: 45 } as never);
    expect(hssJointGeometry(at)!.outside).toBe('turned');
  });

  it('a force on a tube takes the stress the analysis gives there; without results it waits', () => {
    truss(box(0.1, 0.1, 0.006), box(0.05, 0.05, 0.004));
    const el = [...modelStore.elements.keys()][2]!;
    saveEntry('tubeLoads', { id: 't1', elementId: el, kind: 'longitudinal', x: 1, P: 10, t1: 8, N: 100 });
    expect(tubeLoadChecks()[0]!.status).toBe('notVerified');
    solve();
    const [c] = tubeLoadChecks();
    const kp = c!.rows[0]!.inputs.find((i) => i.symbol === 'kp')!.value as number;
    expect(kp).toBeLessThan(1);
    expect(c!.rows[0]!.capacity).toBeGreaterThan(0);
  });
});
