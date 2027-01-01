/** The check against OpenSees, in the MCP workflow only: it needs openseespy (`opensees.check.ts`). */
import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vite.config';

const { test: _own, ...rest } = base as Record<string, unknown>;

export default mergeConfig(rest, defineConfig({
  test: {
    setupFiles: ['./vitest.setup.ts'],
    pool: 'forks',
    maxWorkers: 1,
    testTimeout: 60_000,
    include: ['src/lib/mcp/__tests__/opensees.check.ts'],
  },
}));
