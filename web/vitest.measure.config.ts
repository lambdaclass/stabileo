/**
 * Measurements run on demand, never in CI: `npx vitest run --config vitest.measure.config.ts`.
 * They solve whole models and print their numbers (src/**\/*.measure.ts).
 */
import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vite.config';

const { test: _test, ...rest } = base as Record<string, unknown>;

export default mergeConfig(rest, defineConfig({
  test: {
    setupFiles: ['./vitest.setup.ts'],
    pool: 'forks',
    maxWorkers: 1,
    testTimeout: 3_600_000,
    include: ['src/**/*.measure.ts'],
  },
}));
