import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROUTE_METER_DEFINES, routeMeterDefines } from './build-route-artifact.mjs';
import { build as replay } from './read-route-artifact.mjs';

const fullDefine = {
  '__PUBLIC_FEATURES__.research': 'true',
  '__PUBLIC_FEATURES__.tools': 'true',
  'import.meta.env.STABILEO_OAUTH_LOCALES': JSON.stringify('en,es,it'),
  'import.meta.env.UNRELATED': '"x"',
};

test('the recorded artifact keeps every define the route meter reads, including the OAuth locales', () => {
  assert.deepEqual(Object.keys(routeMeterDefines(fullDefine)).sort(), [...ROUTE_METER_DEFINES].sort());
  assert.ok(ROUTE_METER_DEFINES.includes('import.meta.env.STABILEO_OAUTH_LOCALES'));
});

test('an artifact without the OAuth locales define is refused by name instead of crashing in JSON.parse', () => {
  const { ['import.meta.env.STABILEO_OAUTH_LOCALES']: _, ...stale } = fullDefine;
  assert.throws(() => routeMeterDefines(stale), /route meter define import\.meta\.env\.STABILEO_OAUTH_LOCALES is missing/);
});

test('replaying a recorded artifact hands the meter a define it can read', async () => {
  const artifact = mkdtempSync(join(tmpdir(), 'route-artifact-'));
  const outDir = mkdtempSync(join(tmpdir(), 'route-artifact-out-'));
  const previous = process.env.ROUTE_ARTIFACT;
  try {
    mkdirSync(join(artifact, 'dist/.vite'), { recursive: true });
    writeFileSync(join(artifact, 'dist/.vite/manifest.json'), '{}');
    writeFileSync(join(artifact, 'chunks.json'), JSON.stringify({ define: routeMeterDefines(fullDefine), chunks: [] }));
    process.env.ROUTE_ARTIFACT = artifact;
    let locales;
    await replay({ build: { outDir }, plugins: [{ configResolved(config) {
      locales = JSON.parse(routeMeterDefines(config.define)['import.meta.env.STABILEO_OAUTH_LOCALES']).split(',');
    } }] });
    assert.deepEqual(locales, ['en', 'es', 'it']);
  } finally {
    if (previous === undefined) delete process.env.ROUTE_ARTIFACT; else process.env.ROUTE_ARTIFACT = previous;
    rmSync(artifact, { recursive: true, force: true });
    rmSync(outDir, { recursive: true, force: true });
  }
});
