/** A tube under CIRSOC 301 reaches CIRSOC 302 through the real solver and stores: its torsion, its seam and the rows it shows. */
import { describe, it, expect, beforeAll } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { verificationStore } from '../verification.svelte';
import { runSteelCheck } from '../steel-check';
import { steelCheckRows } from '../../engine/design/check-rows';
import * as wasmSolver from '../../engine/wasm-solver';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

const RHS = { name: 'RHS 200x100x4', a: 23.36e-4, iy: 1240.2859e-8, iz: 420.7659e-8, h: 0.2, b: 0.1, tw: 0.004, tf: 0.004, j: 969.9777e-8, shape: 'RHS' };
const CHS = { name: 'CHS 168.3x4', a: 20.6465e-4, iy: 697.0917e-8, iz: 697.0917e-8, h: 0.1683, b: 0.1683, tw: 0.004, tf: 0.004, j: 1394.1834e-8, shape: 'CHS' };

/** A 3 m cantilever with a force down (kN) and a torque (kN·m) at its tip. */
function cantilever(section: Record<string, unknown>, force: number, torque: number, axial = 0) {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); uiStore.analysisMode = 'pro';
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const mat = modelStore.addMaterial({ name: 'F-31', e: 200000, nu: 0.3, rho: 78.5, fy: 310, fu: 400 } as never);
  const sec = modelStore.addSection(section as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(3, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.addNodalLoad3D(b, -axial, 0, -force, torque, 0, 0, 1);
  const r = modelStore.solve3D(false, false, true);
  if (typeof r === 'string' || !r) throw new Error(String(r));
  resultsStore.setResults3D(r as never);
  runSteelCheck();
  const v = verificationStore.steelMap.get(e)!;
  return { v, rows: steelCheckRows(v), verdict: verificationStore.memberVerdict(e) };
}

describe('a tube under CIRSOC 301', () => {
  it('takes φ = 0,85 seamed and 0,90 seamless, and says which when the section does not', () => {
    const seamed = cantilever({ ...RHS, fabrication: 'welded' }, 2, 0), seamless = cantilever({ ...RHS, fabrication: 'rolled' }, 2, 0);
    expect(seamed.v.shear.phiVn).toBeCloseTo(252.96, 1);
    expect(seamless.v.shear.phiVn).toBeCloseTo(267.84, 1);
    expect(seamed.v.fabrication).toEqual({ basis: 'declared', welded: true, tube: true });
    const open = cantilever(RHS, 2, 0);
    expect(open.v.fabrication).toMatchObject({ basis: 'undeclared', governs: 'welded', dependsOnIt: false, tube: true });
    expect(open.v.shear.phiVn).toBeCloseTo(252.96, 1);
  });

  it('shows its rows as CIRSOC 302-2005 with that regulation’s clauses', () => {
    const { rows } = cantilever({ ...RHS, fabrication: 'welded' }, 2, 0, 20);
    expect(new Set(rows.map((r) => `${r.code} ${r.edition}`))).toEqual(new Set(['cirsoc-302 2005']));
    expect(rows.map((r) => r.clause)).toEqual(expect.arrayContaining(['4.2', '5.1', '5.2', '7.1.2', '2.3']));
    expect(rows.every((r) => r.derivationMessages?.[0]?.key === 'steelSheet.c302.basis')).toBe(true);
  });

  it('adds the torsion once it passes a fifth of φTn = 23,76 kN·m', () => {
    const at = (torque: number) => cantilever({ ...RHS, fabrication: 'welded' }, 2, torque);
    expect(at(4.5).rows.some((r) => r.clause === '7.2.1')).toBe(false);
    const row = at(12).rows.find((r) => r.clause === '7.2.1')!;
    expect(row.ratio).toBeCloseTo(6 / 32.6815 + (2 / 252.96 + 12 / 23.7594) ** 2, 3);
    const over = at(26);
    expect(over.v.overallStatus).toBe('fail');
    expect(over.verdict.status).toBe('fail');
  });

  it('holds a tube whose verdict its seam decides, and leaves a seamless round one to CIRSOC 301', () => {
    const capacity = (fabrication: string) => 1 / cantilever({ ...RHS, fabrication }, 1, 0).v.flexureZ.ratio;
    const force = (capacity('rolled') + capacity('welded')) / 2;
    const held = cantilever(RHS, force, 0);
    expect(held.v.fabrication).toMatchObject({ dependsOnIt: true });
    expect(held.verdict.holds.map((h) => h.key)).toContain('verdict.hold.steelSeam');
    const round = cantilever({ ...CHS, fabrication: 'rolled' }, 1, 5);
    expect(round.rows.map((r) => r.code)).not.toContain('cirsoc-302');
    expect(cantilever({ ...CHS, fabrication: 'welded' }, 1, 8).rows.some((r) => r.clause === '7.2.1')).toBe(true);
  });
});
