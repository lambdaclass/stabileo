import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { it } from 'vitest';
import { checkE2eHooks } from '../../../../scripts/e2e-hook-bundle';
import { viteBuild } from './shared-build';

// Standalone build tests need their own bundle. CI runs the same check on the site it serves.
it('a VITE_E2E=1 build DOES contain the test-hook code', async () => {
  const outDir = fileURLToPath(new URL('../../../../.dist-hookgate-on', import.meta.url));
  try {
    await viteBuild(outDir, { env: { VITE_E2E: '1' }, timeout: 240_000 });
    checkE2eHooks(outDir);
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
}, 300_000);
