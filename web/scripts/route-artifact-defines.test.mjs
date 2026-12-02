import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROUTE_METER_DEFINES, routeArtifactInventory, routeMeterDefines, writeRouteArtifactInventory } from './build-route-artifact.mjs';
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

function recordCandidate(candidateDefine) {
  const artifact = mkdtempSync(join(tmpdir(), 'route-artifact-'));
  const { inventory, plugin } = routeArtifactInventory();
  plugin.configResolved({ define: candidateDefine });
  plugin.writeBundle({}, {});
  mkdirSync(join(artifact, 'dist/.vite'), { recursive: true });
  writeFileSync(join(artifact, 'dist/.vite/manifest.json'), '{}');
  writeRouteArtifactInventory(artifact, inventory);
  return artifact;
}

async function replayArtifact(artifact, meterKeys) {
  const outDir = mkdtempSync(join(tmpdir(), 'route-artifact-out-'));
  const previous = process.env.ROUTE_ARTIFACT;
  try {
    process.env.ROUTE_ARTIFACT = artifact;
    let read;
    await replay({ build: { outDir }, plugins: [{ configResolved(config) {
      read = routeMeterDefines(config.define, meterKeys);
    } }] });
    return read;
  } finally {
    if (previous === undefined) delete process.env.ROUTE_ARTIFACT; else process.env.ROUTE_ARTIFACT = previous;
    rmSync(artifact, { recursive: true, force: true });
    rmSync(outDir, { recursive: true, force: true });
  }
}

const replayCandidate = (candidateDefine, meterKeys) => replayArtifact(recordCandidate(candidateDefine), meterKeys);

test('replaying a recorded artifact hands the meter a define it can read', async () => {
  const read = await replayCandidate(fullDefine, ROUTE_METER_DEFINES);
  assert.deepEqual(JSON.parse(read['import.meta.env.STABILEO_OAUTH_LOCALES']).split(','), ['en', 'es', 'it']);
});

test('a define the builder does not list still reaches the meter after replay', async () => {
  const introduced = 'import.meta.env.STABILEO_INTRODUCED_LATER';
  assert.ok(!ROUTE_METER_DEFINES.includes(introduced));
  const read = await replayCandidate({ ...fullDefine, [introduced]: '"de,it"' }, [...ROUTE_METER_DEFINES, introduced]);
  assert.equal(read[introduced], '"de,it"');
  assert.equal(read['import.meta.env.STABILEO_OAUTH_LOCALES'], JSON.stringify('en,es,it'));
});

test('a define the candidate config does not declare is recorded without it and refused by name after replay', async () => {
  const { ['import.meta.env.STABILEO_OAUTH_LOCALES']: _, ...candidate } = fullDefine;
  let artifact;
  assert.doesNotThrow(() => { artifact = recordCandidate(candidate); });
  assert.deepEqual(JSON.parse(readFileSync(join(artifact, 'chunks.json'), 'utf8')).define, candidate);
  await assert.rejects(replayArtifact(artifact, ROUTE_METER_DEFINES), /route meter define import\.meta\.env\.STABILEO_OAUTH_LOCALES is missing/);
});

test('the recorded artifact keeps the candidate config define as declared', () => {
  const { inventory, plugin } = routeArtifactInventory();
  plugin.configResolved({ define: fullDefine });
  assert.deepEqual(inventory.define, fullDefine);
});
