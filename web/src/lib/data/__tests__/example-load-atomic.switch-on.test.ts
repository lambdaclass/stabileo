import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { exampleProgress } from '../../store/example-progress.svelte';
import { msg } from '../../codes/message';
import { PRO_EXAMPLES, exampleEntry } from '../pro-examples';

const refuse = vi.hoisted(() => ({ on: false }));
vi.mock(import('../../store/saved-loads'), async (original) => {
  const real = await original();
  return { ...real, generateSavedLoads: () => (refuse.on ? [msg('loadPlan.blocked.unmeshedPlateThermal')] : real.generateSavedLoads()) };
});

const solver = vi.hoisted(() => ({ during: undefined as (() => void) | undefined }));
vi.mock(import('../../engine/wasm-solver'), async (original) => {
  const real = await original();
  return { ...real, initSolver: async () => { await real.initSolver(); const during = solver.during; solver.during = undefined; during?.(); } };
});

const house = PRO_EXAMPLES.find((e) => e.id === 'pro-rc-house')!;
const frame = PRO_EXAMPLES.find((e) => e.id === 'pro-plane-frame-seismic')!;

function content(): string {
  const { solvedWith: _stamp, ...model } = modelStore.snapshot() as unknown as Record<string, unknown>;
  return JSON.stringify(model);
}

function recordSteps(): string[] {
  const steps: string[] = [];
  const step = exampleProgress.step.bind(exampleProgress);
  vi.spyOn(exampleProgress, 'step').mockImplementation((s) => { steps.push(s); step(s); });
  return steps;
}

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; refuse.on = false; solver.during = undefined; });
afterEach(() => { uiStore.analysisMode = '3d'; refuse.on = false; vi.restoreAllMocks(); });

describe('an example whose loads are refused', () => {
  it('rejects, ends its progress card before the drawing, and leaves the model it found', async () => {
    await frame.load();
    const before = content();
    expect(modelStore.elements.size).toBe(frame.stats.members);
    refuse.on = true;
    const steps = recordSteps();
    await expect(house.load()).rejects.toMatchObject({ key: 'pro.examples.loadGenerationRefused' });
    expect(steps).toEqual(['loads']);
    expect(exampleProgress.now).toBeNull();
    expect(content()).toBe(before);
  }, 300_000);

  it('loads in full once the generator accepts it, its progress card reaching the drawing', async () => {
    const steps = recordSteps();
    await house.load();
    expect(steps).toEqual(['loads', 'draw']);
    expect(modelStore.elements.size).toBe(house.stats.members);
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')!;
    expect(modelStore.analysis?.selfWeight).toEqual([{ caseId: dead.id, direction: 'Z', factor: -1 }]);
    expect(modelStore.model.loadCases.some((c) => c.type === 'W')).toBe(true);
    expect(modelStore.combinations.length).toBeGreaterThan(0);
    expect(modelStore.loads.length + [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad').length).toBeGreaterThan(0);
  }, 300_000);
});

describe('an example load and the work around it', () => {
  it('settles pending work in full before the snapshot a refused load restores', async () => {
    await frame.load();
    const settled = modelStore.nodes.size + 1;
    let applied = false;
    const drop = modelStore.untilSettled((why) => {
      if (why !== 'read' || applied) return;
      applied = true;
      drop();
      modelStore.addNode(90, 90, 0);
    });
    refuse.on = true;
    await expect(house.load()).rejects.toMatchObject({ key: 'pro.examples.loadGenerationRefused' });
    drop();
    expect(applied).toBe(true);
    expect(modelStore.nodes.size).toBe(settled);
    expect(modelStore.elements.size).toBe(frame.stats.members);
  }, 300_000);

  it('refuses without restoring when the model is edited while the loads are coming', async () => {
    await frame.load();
    const step = exampleProgress.step.bind(exampleProgress);
    vi.spyOn(exampleProgress, 'step').mockImplementation((s) => { step(s); if (s === 'loads') modelStore.addNode(77, 77, 0); });
    await expect(house.load()).rejects.toMatchObject({ key: 'pro.examples.loadSuperseded' });
    expect([...modelStore.nodes.values()].some((n) => n.x === 77 && n.y === 77)).toBe(true);
    expect(modelStore.elements.size).toBe(house.stats.members);
    expect(modelStore.loads.length).toBe(0);
    expect(modelStore.model.loadCases.some((c) => c.type === 'W')).toBe(false);
    expect(modelStore.combinations.length).toBe(0);
    expect(exampleProgress.now).toBeNull();
  }, 300_000);

  it('does not generate loads over another project opened while the loads are coming', async () => {
    await frame.load();
    const step = exampleProgress.step.bind(exampleProgress);
    vi.spyOn(exampleProgress, 'step').mockImplementation((s) => { step(s); if (s === 'loads') { modelStore.clear(); modelStore.addNode(5, 5, 0); } });
    await expect(house.load()).rejects.toMatchObject({ key: 'pro.examples.loadSuperseded' });
    expect(modelStore.nodes.size).toBe(1);
    expect(modelStore.elements.size).toBe(0);
    expect(modelStore.loads.length).toBe(0);
  }, 300_000);

  it('still loads in full when nothing happens while the loads are coming', async () => {
    await frame.load();
    await house.load();
    expect(modelStore.elements.size).toBe(house.stats.members);
    expect(modelStore.model.loadCases.some((c) => c.type === 'W')).toBe(true);
  }, 300_000);

  function houseWith(during: () => void): typeof house {
    const real = house.codeFile!;
    return exampleEntry({ id: house.id, source: 'code', codeFile: async () => { const file = await real(); during(); return file; }, group: 'rcBuildings', tags: [], stats: house.stats, selfWeight: 'all', combinations: 'own', loads: 'generator' });
  }

  it('does not install over a project opened while the example is fetched', async () => {
    await frame.load();
    const other = modelStore.snapshot();
    const opened = content();
    modelStore.clear();
    modelStore.addNode(1, 2, 3);
    await expect(houseWith(() => modelStore.restore(other)).load()).rejects.toMatchObject({ key: 'pro.examples.loadSuperseded' });
    expect(modelStore.elements.size).toBe(frame.stats.members);
    expect(content()).toBe(opened);
  }, 300_000);

  it('does not install over an edit made while the example is fetched', async () => {
    await frame.load();
    await expect(houseWith(() => modelStore.addNode(66, 66, 0)).load()).rejects.toMatchObject({ key: 'pro.examples.loadSuperseded' });
    expect([...modelStore.nodes.values()].some((n) => n.x === 66 && n.y === 66)).toBe(true);
    expect(modelStore.elements.size).toBe(frame.stats.members);
  }, 300_000);

  it('neither generates loads over nor rolls back a project opened right after the example is installed', async () => {
    await frame.load();
    const other = modelStore.snapshot();
    const opened = content();
    const present = uiStore.useNative3DPresentation.bind(uiStore);
    vi.spyOn(uiStore, 'useNative3DPresentation').mockImplementation(() => { present(); queueMicrotask(() => modelStore.restore(other)); });
    await expect(house.load()).rejects.toMatchObject({ key: 'pro.examples.loadSuperseded' });
    expect(modelStore.elements.size).toBe(frame.stats.members);
    expect(content()).toBe(opened);
  }, 300_000);

  it('restores the project it found when the step before the loads throws', async () => {
    await frame.load();
    const before = content();
    const step = exampleProgress.step.bind(exampleProgress);
    vi.spyOn(exampleProgress, 'step').mockImplementation((s) => { step(s); if (s === 'loads') throw new Error('progress failed'); });
    await expect(house.load()).rejects.toThrow('progress failed');
    expect(content()).toBe(before);
    expect(exampleProgress.now).toBeNull();
  }, 300_000);

  it('neither generates loads over nor rolls back an edit queued right after the example is installed', async () => {
    await frame.load();
    const present = uiStore.useNative3DPresentation.bind(uiStore);
    let queued = false;
    vi.spyOn(uiStore, 'useNative3DPresentation').mockImplementation(() => { present(); if (!queued) { queued = true; queueMicrotask(() => modelStore.addNode(55, 55, 0)); } });
    await expect(house.load()).rejects.toMatchObject({ key: 'pro.examples.loadSuperseded' });
    expect([...modelStore.nodes.values()].some((n) => n.x === 55 && n.y === 55)).toBe(true);
    expect(modelStore.elements.size).toBe(house.stats.members);
    expect(modelStore.loads.length).toBe(0);
    expect(modelStore.model.loadCases.some((c) => c.type === 'W')).toBe(false);
    expect(modelStore.combinations.length).toBe(0);
  }, 300_000);

  it('does not install over an edit made while the engine is loading', async () => {
    await frame.load();
    solver.during = () => modelStore.addNode(44, 44, 0);
    await expect(house.load()).rejects.toMatchObject({ key: 'pro.examples.loadSuperseded' });
    expect([...modelStore.nodes.values()].some((n) => n.x === 44 && n.y === 44)).toBe(true);
    expect(modelStore.elements.size).toBe(frame.stats.members);
  }, 300_000);

  it('does not install over a project opened while the engine is loading', async () => {
    await frame.load();
    const other = modelStore.snapshot();
    const opened = content();
    modelStore.clear();
    modelStore.addNode(1, 2, 3);
    solver.during = () => modelStore.restore(other);
    await expect(house.load()).rejects.toMatchObject({ key: 'pro.examples.loadSuperseded' });
    expect(modelStore.elements.size).toBe(frame.stats.members);
    expect(content()).toBe(opened);
  }, 300_000);
});
