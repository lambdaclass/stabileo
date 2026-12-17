import { describe, expect, it, vi } from 'vitest';

const runnerImport = vi.hoisted(() => vi.fn(async (_file: string, _options: { define?: Record<string, unknown> }) => ({ module: { computeCensus: () => ({ counted: true }) } })));
vi.mock('vite', () => ({ runnerImport }));

import { coverageCensusPlugin } from '../../../../scripts/coverage-census.mjs';

type Hooks = { configResolved: (c: { define?: Record<string, unknown> }) => void; buildStart: () => Promise<void>; resolveId: (s: string) => string | null; load: (id: string) => Promise<string> };

describe('the coverage census plugin', () => {
  it('counts before the build transforms anything, so the page’s import does not wait behind the build', async () => {
    const plugin = coverageCensusPlugin() as unknown as Hooks;
    plugin.configResolved({ define: { __PUBLIC_FEATURES__: '{}', OTHER: '1' } });
    await plugin.buildStart();
    expect(runnerImport).toHaveBeenCalledTimes(1);
    expect(runnerImport.mock.calls[0]![1]).toMatchObject({ define: { __PUBLIC_FEATURES__: '{}' } });
    const code = await plugin.load(plugin.resolveId('virtual:coverage-census')!);
    expect(code).toBe('export default {"counted":true};');
    expect(runnerImport, 'the page takes the census counted at the start').toHaveBeenCalledTimes(1);
  });
});
