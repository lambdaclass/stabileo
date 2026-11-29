import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const webRoot = fileURLToPath(new URL('../../../', import.meta.url));

function runShim(plugin: string) {
  const artifact = mkdtempSync(join(tmpdir(), 'route-artifact-'));
  try {
    mkdirSync(join(artifact, 'dist/.vite'), { recursive: true });
    writeFileSync(join(artifact, 'dist/a.js'), 'export {};');
    writeFileSync(join(artifact, 'dist/.vite/manifest.json'), JSON.stringify({ a: { file: 'a.js' } }));
    writeFileSync(join(artifact, 'chunks.json'), JSON.stringify({ define: { X: '1' }, chunks: [{ fileName: 'a.js', modules: {} }] }));
    const script = `
      const { build } = await import('vite');
      const log = [];
      const tick = () => new Promise(r => setTimeout(r, 20));
      const plugin = ${plugin};
      try { await build({ plugins: [plugin], build: { outDir: ${JSON.stringify(join(artifact, 'out'))} } }); log.push('resolved'); }
      catch (e) { log.push('rejected:' + e.message); }
      console.log(JSON.stringify(log));`;
    const result = spawnSync(process.execPath, ['--import', './scripts/read-route-artifact.mjs', '--input-type=module', '-e', script],
      { cwd: webRoot, env: { ...process.env, ROUTE_ARTIFACT: artifact }, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr);
    return JSON.parse(result.stdout.trim().split('\n').pop()!);
  } finally {
    rmSync(artifact, { recursive: true, force: true });
  }
}

it.fails('known wrong result: #2595 the route-artifact build waits for asynchronous plugin hooks in order', () => {
  expect(runShim(`{
    async configResolved(c) { await tick(); log.push('config:' + c.define.X); },
    async generateBundle(_o, bundle) { log.push('bundle:' + Object.keys(bundle).join()); await tick(); log.push('bundle-done'); },
  }`)).toEqual(['config:1', 'bundle:a.js', 'bundle-done', 'resolved']);
});

it.fails('known wrong result: #2595 the route-artifact build rejects when an asynchronous plugin hook fails', () => {
  expect(runShim(`{ async generateBundle() { await tick(); throw new Error('route budget'); } }`)).toEqual(['rejected:route budget']);
});

it('the route-artifact build runs synchronous plugin hooks', () => {
  expect(runShim(`{ configResolved(c) { log.push('config:' + c.define.X); }, generateBundle() { log.push('bundle'); } }`))
    .toEqual(['config:1', 'bundle', 'resolved']);
});
