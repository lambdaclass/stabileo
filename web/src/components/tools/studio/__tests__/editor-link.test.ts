import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as engine from '../../../../lib/engine/wasm-solver';
import { modelStore } from '../../../../lib/store/model.svelte';
import { uiStore } from '../../../../lib/store/ui.svelte';
import { decompressSnapshot, loadFromShareLink } from '../../../../lib/utils/url-sharing';
import { editorUrl } from '../../share';
import { STEEL, loadSections, type Section } from '../kit/catalog';
import { profileOf, steelOf } from '../kit/editor.svelte';
import { solveArch } from '../arch/solve';
import { defaultState as defaultArch } from '../arch/state';
import { beamModel, solveBeam } from '../beam/solve';
import { defaultState as defaultBeam, settle } from '../beam/state';
import { columnForEditor } from '../column/editor';
import { buckled, euler } from '../column/solve';
import { ENDS as COLUMN_ENDS, defaultState as defaultColumn } from '../column/state';
import { crossed } from '../influence/envelope';
import { effectOf, influenceLine } from '../influence/line';
import { defaultState as defaultCrossing } from '../influence/state';
import { solvePortal } from '../portal/solve';
import { defaultState as defaultPortal } from '../portal/state';
import { vibrationForEditor } from '../vibration/editor';
import { vibrate } from '../vibration/solve';
import { ENDS as VIBRATION_ENDS, defaultState as defaultVibration } from '../vibration/state';
import { bucklingBasic2D } from '../../../../lib/actions/second-order';
import { basicModal2D } from '../../../../lib/engine/eigen-mesh';
import type { SoBucklingResult } from '../../../../lib/engine/second-order/run-buckling';
import { portalForEditor } from '../portal/editor';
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

describe('a column, a frame, a crossing or a vibrating beam opened in the editor', () => {
  let profiles: readonly Section[];
  beforeAll(async () => { profiles = await loadSections('ec3', 'beam'); });
  const dressed = (section: Section, steel = STEEL.ec3.beam) => ({ sections: new Map([[1, profileOf(section)]]), materials: new Map([[1, steelOf(steel, section)]]) });

  it.each(COLUMN_ENDS)('a %s column keeps its loads in their cases, and buckles there under the same force', async (ends) => {
    const section = (await loadSections('ec3', 'square'))[20];
    for (const brace of [0, 0.5]) {
      const s = { ...defaultColumn('ec3'), ends, brace, dead: 40, live: 90 }, { model, options } = columnForEditor(s, section), store = opened(editorUrl(model, 'column', options));
      expect([...store.loads].map(l => [(l.data as { caseId: number }).caseId, (l.data as { fz: number }).fz])).toEqual([[1, -40], [2, -90]]);
      expect(store.combinations.map(c => c.name)).toEqual(['1.35 D + 1.5 L']);
      expect([...store.sections.values()][0]).toMatchObject({ name: section.name, shape: 'RHS' });
      const input = store.buildSolverInput(false)!, first = engine.solve(input).elementForces;
      expect(first.map(f => f.nStart)).toEqual(first.map(() => expect.closeTo(-130, 6)));
      const found = bucklingBasic2D(input) as SoBucklingResult;
      expect(Math.abs(found.modes[0].loadFactor * 130 / euler(s, section, buckled(engine, ends, brace).length * s.height) - 1)).toBeLessThan(0.01);
    }
  });

  it('a frame with a ridge gives the same moments and sway', () => {
    const s = { ...defaultPortal('ec3'), rise: 1.5, bases: 'fixed' as const, wind: 25 }, r = solvePortal(engine, s, profiles[15]), { model, options } = portalForEditor(s, profiles[15]);
    const store = opened(editorUrl(model, 'portal', options)), solved = engine.solve(store.buildSolverInput(false)!);
    expect([...store.loads].map(l => (l.data as { caseId: number }).caseId)).toEqual([1, 1, 2, 2, 3]);
    expect(store.model.loadCases.slice(0, 3).map(c => c.type)).toEqual(['D', 'L', 'W']);
    r.members.forEach((m, k) => expect(Math.abs(Math.abs(solved.elementForces[k].mStart) - Math.abs(m.stations[0].m))).toBeLessThan(2e-3 * Math.abs(r.peak.m)));
    expect(solved.displacements.find(d => d.nodeId === 2)!.ux / r.members[0].stations.at(-1)!.dx).toBeCloseTo(1, 2);
    expect(solved.reactions.reduce((sum, p) => sum + p.rz, 0)).toBeCloseTo(r.total, 6);
  });

  it('a crossing opens with the vehicle where it is, and the reaction there is the one read off the line', () => {
    const s = { ...defaultCrossing('ec3'), effect: 'reaction' as const, front: 15 }, by = profiles[15], model = beamModel(crossed(s, s.front), by);
    const solved = engine.solve(opened(editorUrl(model, 'crossing', dressed(by))).buildSolverInput(false)!);
    expect(solved.reactions.find(p => p.nodeId === model.supports.get(2)!.nodeId)!.rz).toBeCloseTo(effectOf(influenceLine(engine, s, by), s, s.front), 5);
  });

  it.each(VIBRATION_ENDS)('a %s beam vibrates in the editor as fast as in the tool', (ends) => {
    const s = { ...defaultVibration('ec3'), ends }, section = profiles[14], { model, options } = vibrationForEditor(s, section);
    const store = opened(editorUrl(model, 'vibration', options));
    const { modes } = basicModal2D(store.buildSolverInput(false)!, store.model as never) as { modes: { frequency: number }[] };
    vibrate(engine, s, section).modes.slice(0, 2).forEach((m, k) => expect(modes[k].frequency / m.frequency).toBeCloseTo(1, 3));
  });
});
