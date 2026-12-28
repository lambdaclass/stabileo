import { beforeEach, expect, it } from 'vitest';
import { modelStore, uiStore } from '..';
import type { ModelSnapshot } from '../history.svelte';
import { compactSnapshotForAi, normalizeSnapshotReleases } from '../../ai/build-model';
import { outcomeFromToolCall } from '../../ai/capabilities/build-model';

type Solved = { reactions: Array<{ nodeId: number; rz: number; my: number }> };

beforeEach(() => {
  modelStore.clear();
  uiStore.analysisMode = '2d';
  uiStore.includeSelfWeight = false;
});

it.fails('#3108 10 kN/m asked downward of the assistant on a 6 m beam drawn right to left gives +30 kN at each support', () => {
  const left = modelStore.addNode(0, 0), right = modelStore.addNode(6, 0);
  modelStore.addElement(right, left);
  modelStore.addSupport(left, 'pinned');
  modelStore.addSupport(right, 'rollerX');
  const current = { ...compactSnapshotForAi(modelStore.snapshot() as unknown as Record<string, unknown>), analysisMode: '2d' };
  const answer = outcomeFromToolCall('set_all_beam_loads', { interpretation: 'test', q: -10 }, current, false);
  if (answer?.kind !== 'snapshot') throw new Error('the tool left no model');
  modelStore.restore(normalizeSnapshotReleases(answer.snapshot) as unknown as ModelSnapshot);
  const { reactions } = modelStore.solve(false, 'xy') as Solved;
  expect(reactions.map((r) => r.rz)).toEqual([expect.closeTo(30, 9), expect.closeTo(30, 9)]);
});

it.fails('#3109 5 kN at the tip and 2 kN/m on a 3 m cantilever solved in XZ give 11 kN and 24 kN·m', () => {
  const root = modelStore.addNode(0, 0, 0), tip = modelStore.addNode(3, 0, 0);
  const member = modelStore.addElement(root, tip);
  modelStore.addSupport(root, 'fixed');
  uiStore.analysisPlane2D = 'xz';
  modelStore.addNodalLoad(tip, 0, -5, 0);
  modelStore.addDistributedLoad(member, -2);
  const { reactions } = modelStore.solve(false, 'xz') as Solved;
  expect(reactions).toHaveLength(1);
  expect([reactions[0]!.rz, Math.abs(reactions[0]!.my)]).toEqual([expect.closeTo(11, 9), expect.closeTo(24, 9)]);
});
