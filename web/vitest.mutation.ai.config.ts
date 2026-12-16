/**
 * The test set Stryker runs against each mutant of the AI modules (stryker.ai.config.json): the
 * plan reader's and the predimensioning's own suites, their invariants included. A survivor is a
 * mutant none of them notices.
 */
import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vite.config';

const { test: _test, ...rest } = base as Record<string, unknown>;

export default mergeConfig(rest, defineConfig({
  test: {
    setupFiles: ['./vitest.setup.ts'],
    pool: 'threads',
    testTimeout: 60_000,
    exclude: ['**/node_modules/**', '**/dist/**', 'e2e/**', '**/.stryker-tmp/**'],
    include: [
      'src/lib/plan-reading/__tests__/**/*.test.ts',
      'src/lib/ai/knowledge/__tests__/predimension*.test.ts',
      'src/lib/ai/knowledge/__tests__/rules-no-regression.test.ts',
      'src/lib/ai/__tests__/provider-errors.invariants.test.ts',
      'src/lib/ai/__tests__/provider-kinds.test.ts',
      'src/lib/ai/__tests__/byo-key-providers.test.ts',
      'src/lib/ai/__tests__/stream-cut.test.ts',
    ],
  },
}));
