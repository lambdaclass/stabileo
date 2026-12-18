/**
 * A model made through the MCP opens in Stabileo as the same model and gives the same results:
 * through the app's own link loader (`loadFromURLHash`) and its own project reader, then the
 * app's own Solve. Results are compared number by number at full precision.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { runGlobalSolve } from '../../engine/live-calc';
import { loadFromURLHash } from '../../utils/url-sharing';
import { deserializeProjectOrThrow } from '../../store/file';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { session, STEEL } from './helpers';

let dir: string;
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'stabileo-mcp-eq-')); process.env.STABILEO_MCP_DIR = dir; });
afterAll(() => { rmSync(dir, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });

/** Every static number of every case and combination, keyed so two solves can be compared entry by entry. */
function allResults(): Map<string, number> {
  const out = new Map<string, number>();
  const put = (prefix: string, r: AnalysisResults3D) => {
    for (const d of r.displacements) for (const k of ['ux', 'uy', 'uz', 'rx', 'ry', 'rz'] as const) out.set(`${prefix} d${d.nodeId} ${k}`, d[k]);
    for (const x of r.reactions) for (const k of ['fx', 'fy', 'fz', 'mx', 'my', 'mz'] as const) out.set(`${prefix} r${x.nodeId} ${k}`, x[k]);
    for (const f of r.elementForces) for (const k of ['nStart', 'nEnd', 'vyStart', 'vyEnd', 'vzStart', 'vzEnd', 'mxStart', 'mxEnd', 'myStart', 'myEnd', 'mzStart', 'mzEnd'] as const) out.set(`${prefix} f${f.elementId} ${k}`, f[k]);
  };
  for (const [id, r] of resultsStore.perCase3D) put(`case ${id}`, r as AnalysisResults3D);
  for (const [id, r] of resultsStore.perCombo3D) put(`combo ${id}`, r as AnalysisResults3D);
  return out;
}

/** What makes the model the model, ids and all, without the bookkeeping a store adds on load. */
function essence() {
  const strip = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && k !== 'id').sort(([a], [b]) => a.localeCompare(b)));
  return {
    nodes: [...modelStore.nodes.values()].map((n) => [n.id, n.x, n.y, n.z ?? 0]),
    elements: [...modelStore.elements.values()].map((e) => [e.id, e.type, e.nodeI, e.nodeJ, e.sectionId, e.materialId, e.releaseI.my, e.releaseI.mz, e.releaseJ.my, e.releaseJ.mz, e.behaviour ?? 'linear']),
    materials: [...modelStore.materials.values()].map((m) => [m.id, m.e, m.nu, m.rho ?? 0]),
    sections: [...modelStore.sections.values()].map((s) => [s.id, s.name, s.a, s.iy, s.iz]),
    supports: [...modelStore.supports.values()].map((s) => [s.nodeId, s.type, JSON.stringify(s.dofRestraints ?? null)]).sort(),
    loads: modelStore.loads.map((l) => JSON.stringify([l.type, strip(l.data as unknown as Record<string, unknown>)])).sort(),
    cases: modelStore.model.loadCases.map((c) => [c.id, c.name, c.type]),
    combinations: modelStore.combinations.map((c) => [c.name, c.factors.map((f) => [f.caseId, f.factor])]),
  };
}

function compare(a: Map<string, number>, b: Map<string, number>) {
  expect([...b.keys()].sort()).toEqual([...a.keys()].sort());
  let worst = 0;
  for (const [k, v] of a) {
    const w = b.get(k)!;
    const scale = Math.max(1, Math.abs(v));
    worst = Math.max(worst, Math.abs(w - v) / scale);
  }
  return worst;
}

async function appSolve(selfWeight: boolean) {
  uiStore.includeSelfWeight = selfWeight;
  uiStore.loadCasesEnabled = true;
  const out = await runGlobalSolve();
  expect(out.ok).toBe(true);
  return allResults();
}

async function openLink(url: string) {
  const hash = url.slice(url.indexOf('#'));
  vi.stubGlobal('location', { hash, pathname: '/app/pro', search: '', origin: 'https://stabileo.com' });
  vi.stubGlobal('history', { replaceState: () => undefined });
  vi.stubGlobal('window', { dispatchEvent: () => true });
  try {
    expect(loadFromURLHash()).toBe('data');
    await new Promise((r) => setTimeout(r, 0));
  } finally {
    vi.unstubAllGlobals();
  }
}

const RICH = {
  name: 'Two-bay frame with bracing',
  nodes: [
    { id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 5, y: 0, z: 0 }, { id: 3, x: 10, y: 0, z: 0 },
    { id: 4, x: 0, y: 0, z: 4 }, { id: 5, x: 5, y: 0, z: 4 }, { id: 6, x: 10, y: 0, z: 4 },
    { id: 7, x: 0, y: 4, z: 0 }, { id: 8, x: 0, y: 4, z: 4 },
  ],
  elements: [
    [1, 'frame', 1, 4, 2], [2, 'frame', 2, 5, 2], [3, 'frame', 3, 6, 2], [4, 'frame', 4, 5, 1], [5, 'frame', 5, 6, 1],
    [6, 'truss', 1, 5, 3], [7, 'truss', 2, 4, 3], [8, 'frame', 7, 8, 2], [9, 'frame', 4, 8, 1], [10, 'truss', 1, 8, 3],
  ].map(([id, type, i, j, s]) => ({ id, type, nodeI: i, nodeJ: j, sectionId: s, materialId: 1 })),
  materials: [STEEL],
  sections: [{ id: 1, name: 'IPE 300' }, { id: 2, name: 'HEB 200' }, { id: 3, name: 'L 50x50x5' }],
  supports: [
    { nodeId: 1, type: 'fixed3d' }, { nodeId: 2, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: true } }, { nodeId: 7, type: 'fixed3d' },
  ],
  load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }, { id: 3, name: 'Wind', type: 'W' }],
  loads: [
    { type: 'distributed3d', data: { elementId: 4, qZI: -10, qZJ: -10, frame: 'global', caseId: 1 } },
    { type: 'distributed3d', data: { elementId: 5, qZI: -6, qZJ: -14, frame: 'global', caseId: 2 } },
    { type: 'distributed3d', data: { elementId: 9, qYI: 2, qYJ: 2, frame: 'local', caseId: 3 } },
    { type: 'nodal3d', data: { nodeId: 6, fx: 12, my: 3, caseId: 3 } },
    { type: 'nodal3d', data: { nodeId: 8, fy: -5, fz: -20, caseId: 2 } },
  ],
};

async function richSession() {
  const s = session();
  await s.call('create_model', RICH);
  await s.call('edit_model', { set_releases: [{ members: [5], start: 'pinned' }], set_behaviour: [{ members: [6, 7], behaviour: 'tensionOnly' }], add_settlements: [{ node: 3, dz: -0.005, case: 'Dead' }] });
  await s.call('set_combinations', { combinations: [{ name: '1.2D+1.6L', factors: { Dead: 1.2, Live: 1.6 } }, { name: '1.2D+L+W', factors: { Dead: 1.2, Live: 1, Wind: 1 } }, { name: '0.9D+W', factors: { Dead: 0.9, Wind: 1 } }] });
  return s;
}

describe('equivalence with the Stabileo app', () => {
  it('the open_in_stabileo link opens the same model in the app\'s loader, and the app\'s Solve gives the same numbers', { timeout: 60_000 }, async () => {
    const { call } = await richSession();
    const solved = await call('solve', { self_weight: true });
    expect(solved.findings.errors).toBe(0);
    const mcp = allResults();
    const model = essence();
    const { url } = await call('open_in_stabileo');
    expect(url.startsWith('https://stabileo.com/app/pro#')).toBe(true);
    modelStore.clear();
    await openLink(url);
    expect(essence()).toEqual(model);
    const worst = compare(mcp, await appSolve(true));
    expect(worst).toBeLessThan(1e-12);
    modelStore.updateLoad(modelStore.loads[0]!.data.id, { qZI: -10.01, qZJ: -10.01 });
    expect(compare(mcp, await appSolve(true))).toBeGreaterThan(1e-5);
  });

  it('the .ded file opens in the app\'s project reader as the same model, with the same numbers', { timeout: 60_000 }, async () => {
    const { call } = await richSession();
    await call('solve', { self_weight: true });
    const mcp = allResults();
    const model = essence();
    const out = await call('export_model', { format: 'ded', file: 'rich.ded' });
    modelStore.clear();
    expect(deserializeProjectOrThrow(readFileSync(join(dir, out.saved), 'utf8'))).toBeTruthy();
    expect(essence()).toEqual(model);
    expect(compare(mcp, await appSolve(true))).toBeLessThan(1e-12);
  });

  it('a generated shed opens through the link with every member, section and support, and solves the same', { timeout: 60_000 }, async () => {
    const { call } = session();
    const g = await call('generate_structure', { kind: 'shed', params: { spanM: 12, bayM: 5, frames: 4, clearHeightM: 5, columnKind: 'solid' } });
    await call('edit_model', { add_member_loads: [{ section: g.roles.purlin.section, qz: -0.6, case: 'D' }] });
    await call('set_combinations', { combinations: [{ name: '1.4D', factors: { D: 1.4 } }] });
    await call('solve', { self_weight: true });
    const mcp = allResults();
    const model = essence();
    const { url } = await call('open_in_stabileo');
    modelStore.clear();
    await openLink(url);
    expect(essence()).toEqual(model);
    expect(compare(mcp, await appSolve(true))).toBeLessThan(1e-12);
  });
});
