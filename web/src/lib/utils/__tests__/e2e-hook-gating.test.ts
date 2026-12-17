/**
 * PROOF that the browser-test hooks are build-time gated.
 *
 * A production artifact must not expose `window.__stabileo` even if a user appends
 * `?e2e=1`. This is enforced by a statically-replaced `import.meta.env.VITE_E2E === '1'`
 * check in `main.ts`, which lets the bundler eliminate the dynamic import entirely.
 *
 * CI checks the plain production build here and the real Playwright bundle in
 * the required E2E Site job. Standalone runs still exercise both real builds.
 *
 * The builds run ASYNCHRONOUSLY on purpose. A synchronous `execFileSync` blocks the
 * Vitest worker's event loop for the whole build, which starves its RPC heartbeat and
 * makes the run die with `[vitest-worker]: Timeout calling "onTaskUpdate"` even though
 * every test passed. Awaiting `execFile` keeps the worker responsive.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { bundleScripts, HOOK_MARKERS } from '../../../../scripts/e2e-hook-bundle';
import { readFileSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sharedBuild, SHARED_PLAIN_BUILD, viteBuild } from './shared-build';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(__dirname, '../../../..');

const SHARED = sharedBuild(SHARED_PLAIN_BUILD);
const OUT_OFF = SHARED ?? '.dist-hookgate-off';

describe('E2E hook build-time gating', () => {
  afterAll(() => {
    if (!SHARED) rmSync(resolve(WEB_ROOT, OUT_OFF), { recursive: true, force: true });
  });

  it('a normal production build contains NO test-hook code', async () => {
    if (!SHARED) await viteBuild(OUT_OFF, { timeout: 240_000 });
    const js = bundleScripts(resolve(WEB_ROOT, OUT_OFF)).join('');
    expect(js.length, 'the build must produce JavaScript assets').toBeGreaterThan(10_000);
    for (const marker of HOOK_MARKERS) {
      expect(js.includes(marker), `production bundle must not contain "${marker}"`).toBe(false);
    }
    // The window property assignment itself must be gone too.
    expect(js.includes('__stabileo')).toBe(false);
  }, 300_000);

  it('main.ts gates the import on the build-time flag, not only on the query flag', () => {
    const main = readFileSync(resolve(WEB_ROOT, 'src/main.ts'), 'utf8');
    expect(main).toContain("import.meta.env.VITE_E2E === '1'");
    // A dynamic import is what lets the bundler drop the module.
    expect(main).toMatch(/import\(['"]\.\/lib\/utils\/e2e-hooks['"]\)/);
    // A static top-level import would defeat the gate.
    expect(main).not.toMatch(/^import .*e2e-hooks/m);
  });

  it('the hook module requires BOTH gates and exposes a frozen, read-only surface', () => {
    const src = readFileSync(resolve(WEB_ROOT, 'src/lib/utils/e2e-hooks.ts'), 'utf8');
    expect(src).toContain('return e2eBuildEnabled() && e2eQueryEnabled();');
    expect(src).toContain("import.meta.env.VITE_E2E === '1'");
    expect(src).toContain('Object.freeze(hooks)');
    expect(src).toContain('Object.freeze(actions)');
    // The read-only query object must not carry mutating members.
    const hooksIface = src.slice(src.indexOf('export interface StabileoTestHooks'), src.indexOf('export interface StabileoTestActions'));
    for (const banned of ['loadExample', 'solve(', 'openDesignTab', 'designAll', 'autoDesign']) {
      expect(hooksIface.includes(banned), `__stabileo must not expose "${banned}"`).toBe(false);
    }
  });

  it('Playwright builds its preview server with VITE_E2E=1', () => {
    const cfg = readFileSync(resolve(WEB_ROOT, 'playwright.config.ts'), 'utf8');
    expect(cfg).toContain('VITE_E2E=1 npm run build:preview');
  });
});
