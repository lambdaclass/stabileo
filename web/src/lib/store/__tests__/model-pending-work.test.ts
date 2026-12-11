import { it, expect } from 'vitest';
import { modelStore } from '..';

it('reports work still landing until each piece of it is released', () => {
  expect(modelStore.hasPendingWork).toBe(false);
  const first = modelStore.untilSettled(() => {});
  const second = modelStore.untilSettled(() => {});
  expect(modelStore.hasPendingWork).toBe(true);
  first();
  expect(modelStore.hasPendingWork).toBe(true);
  second();
  expect(modelStore.hasPendingWork).toBe(false);
});
