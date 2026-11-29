/**
 * Each material's α reaches the solve: a restrained bar's thermal force is E·A·α·ΔT with ITS α.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../wasm-solver';
import { thermalAlphaOf, thermalAlphaForDisplay, thermalFamilyOf, ENGINE_ALPHA } from '../thermal-alpha';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; });
afterEach(() => { uiStore.analysisMode = '3d'; });

/** The axial force in a bar fixed at both ends under ΔT = 20 °C, with material `mat`. */
function restrainedForce(mat: { userDefined?: boolean; e: number; alpha?: number; gradeId?: string }): { n: number; ea: number } {
  modelStore.clear();
  const mid = modelStore.addMaterial({ name: 'M', nu: 0.2, rho: 25, ...mat } as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
  const el = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(el, mid);
  modelStore.addSupport(a, 'fixed3d');
  modelStore.addSupport(b, 'fixed3d');
  modelStore.addThermalLoad(el, 20, 0);
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  const f = r.elementForces.find((x) => x.elementId === el)!;
  const sec = modelStore.sections.get(modelStore.elements.get(el)!.sectionId)!;
  return { n: Math.abs(f.nStart), ea: mat.e * 1000 * sec.a };
}

describe('the thermal expansion coefficient', () => {
  it('is read from the grade or from E, never from fy', () => {
    expect(thermalFamilyOf({ userDefined: false, e: 30_000 })).toBe('concrete');
    expect(thermalFamilyOf({ userDefined: false, e: 200_000 })).toBe('steel');
    expect(thermalFamilyOf({ userDefined: false, e: 70_000 })).toBe('aluminium');
    for (const userDefined of [true, undefined]) {
      expect(thermalAlphaOf({ userDefined, e: 70_000 })).toBeUndefined();
      expect(thermalAlphaOf({ userDefined, e: 70_000, alpha: 9e-6 })).toBe(9e-6);
    }
    expect(thermalFamilyOf({ userDefined: false, e: 11_000 })).toBe('unknown');   // timber or masonry: not told apart
    expect(thermalAlphaForDisplay({ e: 11_000 })).toBe(ENGINE_ALPHA);
    expect(thermalAlphaOf({ e: 11_000 })).toBeUndefined();
    expect(thermalAlphaOf({ e: 11_000, alpha: 5e-6 })).toBe(5e-6);
  });

  for (const [name, mat, alpha] of [
    ['concrete, by its modulus', { userDefined: false, e: 30_000 }, 10e-6],
    ['steel, by its modulus', { userDefined: false, e: 200_000 }, 12e-6],
    ['timber, as stated', { e: 11_000, alpha: 5e-6 }, 5e-6],
  ] as const) {
    it(`reaches a restrained bar: ${name}`, () => {
      const { n, ea } = restrainedForce(mat);
      // To 1e-4: the solver takes A from the section's canonical geometry, which differs from
      // the catalogue's A by 2.5e-5 for this section, the same for every material.
      expect(n / (ea * alpha * 20)).toBeCloseTo(1, 4);
    });
  }
});

it.skip.each(['2d', '3d'] as const)('known wrong result: #2491 checks explicit material coefficients without thermal loading in %s', async mode => {
  uiStore.analysisMode = mode;
  modelStore.clear();
  const a = modelStore.addNode(0, 0), b = modelStore.addNode(4, 0);
  modelStore.addElement(a, b);
  modelStore.addSupport(a, mode === '2d' ? 'fixed' : 'fixed3d');
  modelStore.addNodalLoad(b, 2, 0);
  for (const alpha of [-0.00101, -0.001, -0.000999, 0, 0.000999, 0.001, 0.00101]) {
    modelStore.updateMaterial(1, { alpha });
    const results = mode === '2d' ? [modelStore.solve(), await modelStore.solveAsync()] : [modelStore.solve3D(), await modelStore.solve3DAsync()];
    for (const result of results) {
      if (Math.abs(alpha) >= 0.001) expect.soft(result).toEqual(expect.stringContaining('alpha'));
      else {
        if (!result || typeof result === 'string') throw Error(String(result));
        expect(result.displacements.find(d => d.nodeId === b)!.ux).toBeGreaterThan(0);
      }
    }
  }
});
