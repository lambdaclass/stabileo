import { afterEach, beforeEach, vi } from 'vitest';

const resetModules = vi.resetModules;
let resetDuringTest = false;

vi.resetModules = () => {
  resetDuringTest = true;
  return resetModules();
};

beforeEach(() => { resetDuringTest = false; });

afterEach(async () => {
  if (!resetDuringTest) return;
  resetDuringTest = false;
  await vi.dynamicImportSettled();
  resetModules();
}, 30_000);
