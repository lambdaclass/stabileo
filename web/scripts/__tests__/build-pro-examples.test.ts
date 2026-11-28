import { afterEach, expect, it, vi } from 'vitest';

const { writes, mkdir } = vi.hoisted(() => ({ writes: vi.fn(), mkdir: vi.fn() }));
vi.mock('node:fs', async importOriginal => ({
  ...await importOriginal<typeof import('node:fs')>(), writeFileSync: writes, mkdirSync: mkdir,
}));

const original = process.argv;
afterEach(() => {
  process.argv = original;
  vi.clearAllMocks();
  vi.resetModules();
});

it.skip.each([
  ['mistyped-one', 'mistyped-two'],
  ['pro-plane-frame-seismic', 'mistyped-one', 'mistyped-two'],
])('known wrong result: #2670 reject the entire request for unknown example IDs (%s)', async (...ids) => {
  process.argv = ['node', 'build-pro-examples.ts', ...ids];
  await expect(import('../build-pro-examples')).rejects.toThrow(/mistyped-one.*mistyped-two/);
  expect(mkdir).not.toHaveBeenCalled();
  expect(writes).not.toHaveBeenCalled();
});

it.skip('known wrong result: #2670 write one explicitly requested example', async () => {
  process.argv = ['node', 'build-pro-examples.ts', 'pro-plane-frame-seismic'];
  await import('../build-pro-examples');
  expect(writes).toHaveBeenCalledTimes(1);
  expect(writes.mock.calls[0]![0]).toMatch(/\/pro-plane-frame-seismic\.stabileo\.txt$/);
});
