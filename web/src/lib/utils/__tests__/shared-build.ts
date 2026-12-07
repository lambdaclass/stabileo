import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { buildStamp, sealOf } from '../../../../scripts/build-stamp.mjs';

const WEB_ROOT = resolve(__dirname, '../../../..');

export const SHARED_PLAIN_BUILD = 'STABILEO_SHARED_BUILD';
export const SHARED_PRERENDERED_BUILD = 'STABILEO_SHARED_PRERENDERED_BUILD';

/** The build `make test.web.build` made of this exact tree, or null when the variable is unset.
 * Throws when the build is missing, was made from different sources or was changed since, so a stale dist never passes. */
export function sharedBuild(variable: string): string | null {
  const name = process.env[variable];
  if (!name) return null;
  const dir = resolve(WEB_ROOT, name);
  const stampFile = `${dir}.source-stamp`;
  if (!existsSync(dir) || !existsSync(stampFile)) throw new Error(`${variable}=${name}: no build or no source stamp at ${dir}`);
  const recorded = readFileSync(stampFile, 'utf8').trim();
  const current = sealOf(dir, buildStamp());
  if (recorded !== current) throw new Error(`${variable}=${name} was built from other sources or changed since (stamp ${recorded}, now ${current})`);
  return dir;
}

export async function viteBuild(outDir: string, { env = {}, manifest = false, timeout }: { env?: Record<string, string>; manifest?: boolean; timeout: number }): Promise<void> {
  await promisify(execFile)('npm', ['run', 'build:only', '--', ...(manifest ? ['--manifest'] : []), '--outDir', outDir, '--emptyOutDir', '--logLevel', 'error'], {
    cwd: WEB_ROOT,
    env: { ...process.env, ...env },
    timeout,
    maxBuffer: 32 * 1024 * 1024,
  });
}
