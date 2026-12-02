import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore, resultsStore } from '..';
import { ensurePhysicalModel } from '../plates-from-shells';
import { preparePlatesForAnalysis } from '../physical-plates';
import { meshBeforeAnalysis } from '../mesh-policy.svelte';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { buildSheetRows, redesignerOf, setSheetCode } from '../rc-sheets.svelte';
import { resizeHints } from '../rc-sheets-resize';
import { galleryExample } from '../../data/__tests__/gallery-examples';
import type { Serviceable } from '../../rc-sheets/deflection';
import { DEFLECTION_ROOF_SERVICE, DEFLECTION_ROOF_SERVICE_TS500 } from '../../rc-sheets/missing-input';

beforeAll(async () => { await wasmSolver.initSolver(); });

async function solveSevenStorey(roof = true): Promise<void> {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await galleryExample('pro-edificio-7p').load();
  if (!roof) for (const c of modelStore.model.loadCases.filter((x) => x.type === 'Lr')) modelStore.removeLoadCase(c.id);
  ensurePhysicalModel();
  meshBeforeAnalysis.value = true;
  preparePlatesForAnalysis();
  syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
}

const BALCONIES = ['L4', 'L11', 'L18', 'L25', 'L32', 'L39', 'L46'];
const NO_SERVICE = { 'cirsoc201-2025': DEFLECTION_ROOF_SERVICE, 'aci318-19': DEFLECTION_ROOF_SERVICE, 'ts500-2000': DEFLECTION_ROOF_SERVICE_TS500 } as const;

describe('the seven-storey balconies', () => {
  it('fail their deflection, never read it, while a roof live load has no service combination to read it with', async () => {
    await solveSevenStorey();
    expect(modelStore.model.loadCases.some((c) => c.type === 'Lr')).toBe(true);
    for (const code of Object.keys(NO_SERVICE) as Array<keyof typeof NO_SERVICE>) {
      setSheetCode(code);
      const slabs = buildSheetRows().slab;
      for (const name of BALCONIES) {
        const r = slabs.find((x) => x.name === name)!;
        const at = `${code} ${name}`;
        expect(r.status, at).toBe('fail');
        expect(r.verifications.filter((v) => !v.ok).map((v) => v.label), at).toContain(NO_SERVICE[code]);
        expect(r.verifications.some((v) => v.label.endsWith('.deflection')), at).toBe(false);
      }
    }
  }, 600_000);

  it('verify their deflection with the root strip\'s moment, tension-controlled, in CIRSOC, ACI and TS 500, once the roof live load is taken out', async () => {
    await solveSevenStorey(false);
    expect(modelStore.model.loadCases.some((c) => c.type === 'Lr')).toBe(false);
    const root = [...modelStore.model.elements.values()].find((e) => [e.nodeI, e.nodeJ].every((n) => { const p = modelStore.model.nodes.get(n)!; return p.x === 16 && (p.z ?? 0) === 3.5; }))!;
    const supportB = modelStore.model.sections.get(root.sectionId)!.b!;
    expect(supportB).toBe(0.3);
    const limitMm = ((18 - 16) - supportB / 2) / 240 * 1000;
    for (const code of ['cirsoc201-2025', 'aci318-19', 'ts500-2000'] as const) {
      setSheetCode(code);
      const balconies = buildSheetRows().slab.filter((r) => (r.demand as Serviceable).service?.strip?.reference === 'root');
      expect(balconies.map((r) => r.name), code).toEqual(['L4', 'L11', 'L18', 'L25', 'L32', 'L39', 'L46']);
      for (const r of balconies) {
        const at = `${code} ${r.name}`;
        expect(r.status, at).not.toBe('fail');
        expect(r.verifications.filter((v) => !v.ok).map((v) => v.label), at).toEqual([]);
        const sv = (r.demand as Serviceable).service!;
        expect(sv.dead.m, at).toBeLessThan(0.6 * r.demand.m.topX.value);
        const defl = r.verifications.find((v) => v.label.endsWith('.deflection'))!;
        const delta = Number(/Δ = ([\d,.]+) mm/.exec(defl.demand!)![1]!.replace(',', '.'));
        expect(delta, at).toBeGreaterThan(0);
        expect(defl.capacity, at).toMatch(/ℓ\/240 = 7[,.]7 mm/);
        expect(Math.abs(defl.ratio! * limitMm - delta), at).toBeLessThan(0.05 + 1e-9);
        expect(delta, at).toBeLessThanOrEqual(limitMm + 0.05);
        expect(defl.ratio!, at).toBeLessThanOrEqual(1 + 1e-9);
        expect(r.byDeflection, at).toBe(true);
        const [hint] = resizeHints(r);
        expect(hint, at).toMatchObject({ what: 'slabH', direction: 'stiffen', from: [0.15] });
        const thicker = redesignerOf(r.key)!({ ...r.demand, h: hint!.to![0]! } as never) as typeof r;
        expect(thicker.status, at).not.toBe('fail');
        expect(thicker.byDeflection, at).toBeUndefined();
        const thinner = redesignerOf(r.key)!({ ...r.demand, h: hint!.to![0]! - 0.01 } as never) as typeof r;
        expect(thinner.status === 'fail' || thinner.byDeflection === true, at).toBe(true);
      }
    }
  }, 600_000);
});
