import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { featuresForMode } from '../../../../config/public-features.mjs';
import { axesStore } from '../../axes/axes.svelte';
import type { AxesChoice } from '../../axes/frame';
import { planePointLoad3D } from '../../engine/member-point-loads';
import { fmtQ, unitQ } from '../../store/display-units.svelte';
import { loadLabel } from '../load-label';

beforeEach(() => { vi.stubGlobal('__PUBLIC_FEATURES__', featuresForMode('test')); });
afterEach(() => { axesStore.reset(); vi.unstubAllGlobals(); });

const plane: AxesChoice[] = [
  { up: '+Z', right: '-X', hand: 'right' },
  { up: '-Z', right: '+X', hand: 'right' },
  { up: '-Y', right: '-X', hand: 'left' },
  { up: '+Z', right: '+X', hand: 'right' },
];

it.each(plane)('names a global member point load\'s axial part as the force along the member with up $up, right $right, $hand', (choice) => {
  axesStore.choice = choice;
  const data = { id: 1, elementId: 2, a: 1, p: 0, px: 5, isGlobal: true };
  const [dx, dz] = [4, 3];
  const g = planePointLoad3D(data, dx, dz, true);
  const along = (g.px! * dx + g.pz * dz) / Math.hypot(dx, dz);
  expect(along).toBeCloseTo(5, 12);
  expect(loadLabel({ type: 'pointOnElement', data }, 0)).toBe(`Px=${fmtQ(along, 'force')} ${unitQ('force')} (B2)`);
});
