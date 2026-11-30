import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { featuresForMode } from '../../../../config/public-features.mjs';
import { historyStore, modelStore, uiStore } from '..';
import { whatIf } from '../whatif.svelte';
import { axesStore } from '../../axes/axes.svelte';
import { coordLabels, modelAxisOf, shownCoords } from '../../axes/display';
import type { AxesChoice } from '../../axes/frame';

const settle = () => vi.advanceTimersByTime(61);
let a = 0, b = 0;

function frame(is3D: boolean) {
  a = is3D ? modelStore.addNode(0, 0, 0) : modelStore.addNode(0, 0);
  b = is3D ? modelStore.addNode(4, 0, 3) : modelStore.addNode(4, 3);
  modelStore.addElement(a, b);
  modelStore.addSupport(a, is3D ? 'fixed3d' : 'fixed');
}

function shown(id: number, is3D: boolean) {
  const n = modelStore.nodes.get(id)!;
  return shownCoords(n, is3D);
}

beforeEach(() => {
  vi.stubGlobal('__PUBLIC_FEATURES__', featuresForMode('test'));
  whatIf.abandon(); historyStore.clear(); modelStore.clear();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  whatIf.abandon(); vi.clearAllTimers(); vi.useRealTimers(); modelStore.clear();
  axesStore.reset(); vi.unstubAllGlobals();
});

const plane: AxesChoice[] = [
  { up: '+Z', right: '-X', hand: 'right' },
  { up: '-Z', right: '+X', hand: 'right' },
  { up: '-Y', right: '-X', hand: 'left' },
  { up: '+Z', right: '+X', hand: 'right' },
];
const space: AxesChoice[] = [...plane, { up: '+Y', right: '+Z', hand: 'right' }, { up: '-X', right: '-Y', hand: 'left' }];

it.each(plane)('a displayed plane offset moves the node that way along the shown axes with up $up, right $right, $hand', (choice) => {
  uiStore.analysisMode = '2d';
  axesStore.choice = choice;
  frame(false);
  const before = shown(b, false);
  whatIf.open();
  whatIf.setNodeShift(b, 0, 1.5);
  whatIf.setNodeShift(b, 1, -0.5);
  settle();
  const after = shown(b, false);
  expect(after[0]).toBeCloseTo(before[0] + 1.5, 12);
  expect(after[1]).toBeCloseTo(before[1] - 0.5, 12);
  const n = modelStore.nodes.get(b)!;
  const moved = Math.hypot(n.x - 4, n.y - 3);
  expect(moved).toBeCloseTo(Math.hypot(1.5, 0.5), 12);
});

it.each(space)('a displayed space offset moves the node that way along the shown axes with up $up, right $right, $hand', (choice) => {
  uiStore.analysisMode = '3d';
  axesStore.choice = choice;
  frame(true);
  const before = shown(b, true);
  whatIf.open();
  whatIf.setNodeShift(b, 0, 1);
  whatIf.setNodeShift(b, 1, -2);
  whatIf.setNodeShift(b, 2, 0.5);
  settle();
  const after = shown(b, true);
  expect(after[0]).toBeCloseTo(before[0] + 1, 12);
  expect(after[1]).toBeCloseTo(before[1] - 2, 12);
  expect(after[2]).toBeCloseTo(before[2] + 0.5, 12);
});

it.each([['2d', false], ['3d', true]] as const)('the %s slider labelled with an axis moves the node along that shown axis only', (mode, is3D) => {
  uiStore.analysisMode = mode;
  axesStore.choice = { up: '-Y', right: '-X', hand: 'left' };
  frame(is3D);
  const labels = coordLabels(is3D);
  whatIf.open();
  for (const [k, name] of labels.entries()) {
    const before = modelStore.nodes.get(b)!;
    whatIf.setNodeShift(b, k, 1);
    settle();
    const after = modelStore.nodes.get(b)!;
    const step = [after.x - before.x, after.y - before.y, (after.z ?? 0) - (before.z ?? 0)];
    const { index, sign } = modelAxisOf(name as 'X' | 'Y' | 'Z');
    const modelIndex = is3D ? index : index === 2 ? 1 : index;
    expect(step[modelIndex]).toBeCloseTo(sign, 12);
    expect(step.filter((_, i) => i !== modelIndex).every((v) => Math.abs(v) < 1e-12)).toBe(true);
    whatIf.setNodeShift(b, k, 0);
    settle();
  }
});
