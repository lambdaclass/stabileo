/**
 * The analyses whose solver takes rigid arms get the model with its offsets; the others
 * (`centerlineInput` without `offsets`) refuse a model that has them rather than answer for the
 * same members centred on their nodes.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { centerlineInput, dynamicInput, meshedAnalysisInput } from '../dynamic-input';
import { planModalResult } from '../seismic-modes';
import { t } from '../../i18n';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); });

function portal(offset: boolean) {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3), c = modelStore.addNode(5, 0, 3), d = modelStore.addNode(5, 0, 0);
  modelStore.addElement(a, b, 'frame'); const beam = modelStore.addElement(b, c, 'frame'); modelStore.addElement(c, d, 'frame');
  modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(d, 'fixed3d');
  if (offset) modelStore.setElementOffset(beam, { frame: 'global', i: { x: 0, y: 0, z: -0.25 }, j: { x: 0, y: 0, z: -0.25 } });
}

describe('an advanced analysis of a model with declared insertions', () => {
  it('is refused where the solver has no arms, not solved centred', () => {
    portal(true);
    expect(() => centerlineInput()).toThrow(t('advanced.offsetsUnsupported'));
    expect(() => centerlineInput({ caseDisplacements: true })).toThrow(t('advanced.offsetsUnsupported'));
  });

  it('carries the arms the static solve has where it does', () => {
    portal(true);
    const arms = (input: { constraints?: unknown[] }) => (input.constraints ?? []).filter((x) => (x as { type: string }).type === 'eccentricConnection');
    const solved = arms(modelStore.buildSolverInput3D(false, false)!);
    expect(solved).toHaveLength(2);
    expect(arms(centerlineInput({ offsets: true }))).toEqual(solved);
    expect(arms(dynamicInput().input)).toEqual(solved);
    expect(arms(meshedAnalysisInput().input)).toHaveLength(2);
    expect(planModalResult({ distributed: [], surface: [] } as never, 0.25)).not.toHaveProperty('error');
  });

  it('runs as before where the model declares none', () => {
    portal(false);
    const input = centerlineInput();
    expect(input.constraints ?? []).toEqual([]);
    expect(input.nodes.size).toBe(4);
  });
});
