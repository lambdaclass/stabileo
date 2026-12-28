import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as engine from '../../../../lib/engine/wasm-solver';
import { modelStore } from '../../../../lib/store/model.svelte';
import { uiStore } from '../../../../lib/store/ui.svelte';
import { decompressSnapshot, loadFromShareLink } from '../../../../lib/utils/url-sharing';
import { editorUrl } from '../../share';
import { STEEL, loadSections } from '../kit/catalog';
import { profileOf, steelOf } from '../kit/editor.svelte';
import { solveArch } from '../arch/solve';
import { defaultState as defaultArch } from '../arch/state';
import { solveBeam } from '../beam/solve';
import { defaultState as defaultBeam, settle } from '../beam/state';
import { loadingOn, size, stock } from '../truss/assess';
import { trussForEditor } from '../truss/editor';
import { SHAPES, shapeGeometry } from '../truss/shapes';

beforeAll(async () => { await engine.initSolver(); });
afterEach(() => modelStore.clear());

const opened = (url: string) => { modelStore.restore(decompressSnapshot(url.split('#data=')[1])!); return modelStore; };

describe('a truss opened in the editor', () => {
  it.each(SHAPES)('%s keeps its tubes, steel and cases, and gives the same forces and sag with its own weight', async (shape) => {
    const g = shapeGeometry(shape, 12, 2.2, 6), loads = { deck: 'top', dead: 1.2, live: 2.4, hang: 15, hangAt: 0.4 } as const;
    const a = size(engine, g, 'ec3', stock('ec3', await loadSections('ec3', 'round')), loadingOn(g, loads));
    const { model, options } = trussForEditor(a, loads);
    const url = editorUrl(model, 'truss', options);
    const store = opened(url);
    expect([...store.sections.values()].map(s => [s.name, s.shape, s.a])).toEqual((['top', 'bottom', 'web'] as const).map(k => [a.sizes[k].name, 'CHS', a.sizes[k].a]));
    expect([...store.materials.values()].map(m => [m.name, m.fy])).toEqual(Array(3).fill(['S235', 235]));
    expect(new Set([...store.loads].map(l => (l.data as { caseId: number }).caseId))).toEqual(new Set([1, 2]));
    expect(store.combinations.map(c => [c.name, c.factors])).toEqual([['1.35 D + 1.5 L', [{ caseId: 1, factor: 1.35 }, { caseId: 2, factor: 1.5 }]]]);
    const solved = engine.solve(store.buildSolverInput(true)!);
    const largest = Math.max(...a.bars.map(b => Math.abs(b.service)));
    a.bars.forEach((b, k) => expect(Math.abs(solved.elementForces.find(f => f.elementId === k + 1)!.nStart - b.service)).toBeLessThan(2e-3 * largest));
    expect(Math.max(...solved.displacements.map(d => Math.abs(d.uz)))).toBeCloseTo(a.sag, 3);
    expect(Math.abs(Math.max(...solved.displacements.map(d => Math.abs(d.uz))) / a.sag - 1)).toBeLessThan(2e-3);
  });

  it('asks the editor to add the weight of the steel and to show axial forces', async () => {
    const g = shapeGeometry('pratt', 12, 1.5, 6), loads = { deck: 'top', dead: 1, live: 2, hang: 0, hangAt: 0.5 } as const;
    const { model, options } = trussForEditor(size(engine, g, 'ec3', stock('ec3', await loadSections('ec3', 'round')), loadingOn(g, loads)), loads);
    uiStore.includeSelfWeight = false;
    expect(loadFromShareLink(`#${editorUrl(model, 'truss', options).split('#')[1]}`)).toBe(true);
    expect(uiStore.includeSelfWeight).toBe(true);
    uiStore.includeSelfWeight = false;
  });
});

describe('the combinations of a truss', () => {
  it('are those of its code, and name the one behind the forces shown', async () => {
    const g = shapeGeometry('pratt', 12, 1.5, 6), sections = stock('aisc360', await loadSections('aisc360', 'round'));
    const at = (dead: number, live: number) => { const loads = { deck: 'top', dead, live, hang: 0, hangAt: 0.5 } as const; const a = size(engine, g, 'aisc360', sections, loadingOn(g, loads)); return { a, options: trussForEditor(a, loads).options }; };
    const loaded = at(1, 2), idle = at(1, 0);
    expect(loaded.options.combinations!.map(c => c.name)).toEqual(['1.2 D + 1.6 L', '1.4 D']);
    expect(loaded.a.factors).toEqual([[1.2, 1.6]]);
    expect(idle.a.factors).toEqual([[1.4, 0]]);
    const largest = Math.max(...idle.a.bars.map(b => Math.abs(b.n)));
    idle.a.bars.forEach(b => expect(Math.abs(b.n - 1.4 * b.service)).toBeLessThan(1e-9 * largest));
  });
});

describe('a beam or an arch opened in the editor', () => {
  it('gives the same reactions and moments, with the profile the tool shows', async () => {
    const section = (await loadSections('aisc360', 'beam'))[12], steel = STEEL.aisc360.beam;
    const s = settle({ ...defaultBeam(true, 'aisc360'), points: [{ x: 7, p: 30 }] }), r = solveBeam(engine, s, section);
    const store = opened(editorUrl(r.model, 'beam', { sections: new Map([[1, profileOf(section)]]), materials: new Map([[1, steelOf(steel, section)]]) }));
    const kept = [...store.sections.values()][0];
    expect(kept).toMatchObject({ name: section.name, shape: 'I', h: section.h, b: section.b, tw: section.web, tf: section.t });
    const solved = engine.solve(store.buildSolverInput(false)!);
    s.supports.forEach((_, k) => expect(solved.reactions.find(p => p.nodeId === r.model.supports.get(k + 1)!.nodeId)!.rz).toBeCloseTo(r.reactions[k].r, 6));
  });

  it('keeps the crown hinge and the tie of an arch', async () => {
    const section = (await loadSections('ec3', 'round'))[20];
    for (const ends of ['three', 'tied', 'fixed'] as const) {
      const r = solveArch(engine, { ...defaultArch('ec3'), ends, half: 8 }, section);
      const solved = engine.solve(opened(editorUrl(r.model, 'arch')).buildSolverInput(false)!), before = engine.solve(r.model);
      const scale = Math.max(...before.elementForces.map(f => Math.abs(f.mStart)), 1);
      before.elementForces.forEach((f, k) => { expect(Math.abs(solved.elementForces[k].mStart - f.mStart)).toBeLessThan(1e-4 * scale); expect(Math.abs(solved.elementForces[k].nStart - f.nStart)).toBeLessThan(1e-3); });
    }
  });
});
