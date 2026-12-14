/**
 * Whether a published solve is certified and its discretization error estimated in the
 * background (`certificate.svelte.ts`, `discretization.svelte.ts`). In the browser both run in the
 * solver pool's workers; under Node there is no pool and they run on the caller's thread, minutes
 * on a building, between a test's steps or in its hooks. The unit tests turn them off
 * (`vitest.setup.ts`), and a test that reads them turns them on. The setting lives on
 * `globalThis`, so a module reloaded by `vi.resetModules()` keeps it.
 */
const KEY = Symbol.for('stabileo.backgroundChecks');
const holder = globalThis as { [KEY]?: boolean };

export const backgroundChecks = {
  get on(): boolean { return holder[KEY] ?? true; },
  set(value: boolean): void { holder[KEY] = value; },
};
