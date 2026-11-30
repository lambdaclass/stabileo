import { beforeAll, beforeEach, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { explainedSteps, methodContext } from '../explained-steps.svelte';
import '../../course/course-route';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear();
  explainedSteps.close();
  uiStore.analysisMode = '2d';
  uiStore.includeSelfWeight = false;
});

it('marks the document stale in either direction when self-weight changes and refreshes the snapshot', () => {
  const a = modelStore.addNode(0, 0), b = modelStore.addNode(4, 0);
  modelStore.addElement(a, b);
  modelStore.addSupport(a, 'fixed');
  modelStore.addNodalLoad(b, 0, -10, 0);
  explainedSteps.openMethod('virtualWork');
  expect(explainedSteps.error).toBeNull();
  expect(explainedSteps.doc).not.toBeNull();
  expect(explainedSteps.stale).toBe(false);
  const originalDoc = JSON.stringify(explainedSteps.doc);
  const version = modelStore.modelVersion;
  const without = methodContext()!.ref!.displacements.get(b)!.uz;

  uiStore.includeSelfWeight = true;
  expect(modelStore.modelVersion).toBe(version);
  expect(methodContext()!.ref!.displacements.get(b)!.uz).not.toBe(without);
  expect(explainedSteps.stale).toBe(true);
  expect(JSON.stringify(explainedSteps.doc)).toBe(originalDoc);
  uiStore.includeSelfWeight = false;
  expect(explainedSteps.stale).toBe(false);
  uiStore.includeSelfWeight = true;
  explainedSteps.refresh();
  expect(explainedSteps.error).toBeNull();
  expect(explainedSteps.stale).toBe(false);
  expect(JSON.stringify(explainedSteps.doc)).not.toBe(originalDoc);

  uiStore.includeSelfWeight = false;
  expect(explainedSteps.stale).toBe(true);
  explainedSteps.refresh();
  expect(explainedSteps.stale).toBe(false);
  expect(JSON.stringify(explainedSteps.doc)).toBe(originalDoc);
  explainedSteps.close();
  uiStore.includeSelfWeight = true;
  expect(explainedSteps.stale).toBe(false);
});

async function portalWithoutLoads(): Promise<number> {
  await modelStore.loadExample('portal-frame');
  for (const l of [...modelStore.model.loads]) modelStore.removeLoad(l.data.id);
  expect(modelStore.model.loads).toHaveLength(0);
  return [...modelStore.model.nodes.keys()].sort((a, b) => b - a)[0];
}

it('#2491 refuses a tool launch of a withheld method with a toast and opens nothing', async () => {
  const top = await portalWithoutLoads();
  modelStore.addNodalLoad(top, 10, 0, 0);
  const before = uiStore.toasts.length;
  explainedSteps.openMethod('plasticKinematic', 'tool');
  expect(explainedSteps.isOpen).toBe(false);
  expect(uiStore.toasts.length).toBe(before + 1);
  expect(uiStore.toasts.at(-1)!.type).toBe('error');
});

it.fails.each(['refresh', 'setOption', 'setParam'] as const)('known wrong result: #2491 keeps a tool-opened document open with its reason when a %s finds the method withheld', async (how) => {
  const top = await portalWithoutLoads();
  explainedSteps.openMethod('plasticKinematic', 'tool');
  expect(explainedSteps.view).toBe('doc');
  expect(explainedSteps.error).toEqual({ key: 'course.plastic.req.loads' });
  modelStore.addNodalLoad(top, 10, 0, 0);
  const before = uiStore.toasts.length;
  if (how === 'refresh') explainedSteps.refresh();
  else if (how === 'setOption') explainedSteps.setOption('any', true);
  else explainedSteps.setParam('any', '1');
  expect(explainedSteps.isOpen).toBe(true);
  expect(explainedSteps.view).toBe('doc');
  expect(explainedSteps.methodId).toBe('plasticKinematic');
  expect(explainedSteps.fromTool).toBe(true);
  expect(explainedSteps.error).toEqual({ key: 'knownIssue.PL-2D-INVARIANCE' });
  expect(uiStore.toasts.length).toBe(before);
});
