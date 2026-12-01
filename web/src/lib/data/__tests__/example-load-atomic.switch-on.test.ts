import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { exampleProgress } from '../../store/example-progress.svelte';
import { msg } from '../../codes/message';
import { PRO_EXAMPLES } from '../pro-examples';

const refuse = vi.hoisted(() => ({ on: false }));
vi.mock(import('../../store/saved-loads'), async (original) => {
  const real = await original();
  return { ...real, generateSavedLoads: () => (refuse.on ? [msg('loadPlan.blocked.unmeshedPlateThermal')] : real.generateSavedLoads()) };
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
beforeEach(() => { uiStore.analysisMode = 'pro'; refuse.on = false; });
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
