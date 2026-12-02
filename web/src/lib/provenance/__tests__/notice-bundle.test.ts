import { expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setImmediate } from 'node:timers/promises';
import { readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { packResultChangeNotices } from '../../../../scripts/result-change-metadata.mjs';
import { REGISTRY_LOCALES, type ResultChangeRegistry } from '../registry';
import { readRegistry } from '../../../../scripts/result-changes/registry.mjs';
import { sharedBuild, SHARED_PLAIN_BUILD } from '../../utils/__tests__/shared-build';

const SHARED = sharedBuild(SHARED_PLAIN_BUILD);
const source: ResultChangeRegistry = readRegistry();
const RESULT_CHANGES = { ...source, changes: source.changes.map(({ quantities: _, ...record }) => record) };
const { packed } = packResultChangeNotices(source);

it('uses the production notice inventory for the build expectation', () => {
  expect(RESULT_CHANGES.changes.some(change => change.id === 'plates-coarse-as-modelled-meshed'))
    .toBe(true);
});

async function checkLazyNotices(initial: string, allProduct: string, changes: typeof RESULT_CHANGES.changes) {
  for (const change of changes) {
    const entry = `id:${JSON.stringify(change.id)},resultsVersion:${change.resultsVersion}`;
    expect(allProduct.includes(entry), `duplicate registry entry: ${change.id}`).toBe(false);
    expect(initial.includes(entry), `eager registry entry: ${change.id}`).toBe(false);
    for (const locale of REGISTRY_LOCALES) {
      expect(initial).not.toContain(change.explanation[locale]);
      expect(initial).not.toContain(JSON.stringify(change.explanation[locale]).slice(1, -1));
    }
    await setImmediate();
  }
}

it('known wrong result: #2595 — checking localized release notices gives the build runner an event-loop turn', async () => {
  let serviced = false;
  const turn = setImmediate().then(() => { serviced = true; });
  await checkLazyNotices('', '', RESULT_CHANGES.changes.slice(0, 1));
  expect(serviced).toBe(true);
  await turn;
});

it('loads translated recheck notices outside the static app route closure', async () => {
  const web = resolve(__dirname, '../../../../..', 'web');
  const out = SHARED ?? '.dist-recheck-notice';
  try {
    if (!SHARED) await promisify(execFile)('npx', ['vite', 'build', '--manifest', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], {
      cwd: web, timeout: 240_000, maxBuffer: 32 * 1024 * 1024,
    });
    type Chunk = { file: string; imports?: string[]; dynamicImports?: string[] };
    const manifest = JSON.parse(readFileSync(resolve(web, out, '.vite/manifest.json'), 'utf8')) as Record<string, Chunk>;
    const appKey = Object.keys(manifest).find(key => /^assets\/App-.*\.js$/.test(manifest[key].file));
    const noticesKey = Object.keys(manifest).find(key => /^assets\/applicability-.*\.js$/.test(manifest[key].file));
    expect(appKey).toBeDefined();
    expect(noticesKey).toBeDefined();
    const closure = new Set<string>();
    function visit(key: string) {
      if (closure.has(key)) return;
      closure.add(key);
      for (const dependency of manifest[key].imports ?? []) visit(dependency);
    }
    visit(appKey!);
    expect(closure.has(noticesKey!)).toBe(false);
    expect([...closure].some(key => manifest[key].dynamicImports?.includes(noticesKey!))).toBe(true);
    const initial = [...closure].map(key => readFileSync(resolve(web, out, manifest[key].file), 'utf8')).join('\n');
    const product = new Set<string>();
    function visitProduct(key: string) {
      if (product.has(key) || /components\/research\//.test(key)) return;
      product.add(key);
      for (const dep of [...(manifest[key].imports ?? []), ...(manifest[key].dynamicImports ?? [])]) visitProduct(dep);
    }
    visitProduct(appKey!);
    const allProduct = [...product].map(key => readFileSync(resolve(web, out, manifest[key].file), 'utf8')).join('\n');
    const notices = readFileSync(resolve(web, out, manifest[noticesKey!].file), 'utf8');
    expect(initial).not.toContain(packed);
    const emitted = notices.match(/[A-Za-z0-9+/=]{100,}/g)?.find(value => value === packed);
    expect(emitted).toBe(packed);
    expect(JSON.parse(inflateRawSync(Buffer.from(emitted!, 'base64')).toString('utf8'))).toEqual(RESULT_CHANGES);
    expect(allProduct.split(packed).length - 1).toBe(1);
    await checkLazyNotices(initial, allProduct, RESULT_CHANGES.changes);
    console.info(`App static JavaScript: ${Buffer.byteLength(initial)} bytes; lazy notices: ${Buffer.byteLength(notices)} bytes`);
  } finally {
    if (!SHARED) rmSync(resolve(web, out), { recursive: true, force: true });
  }
}, 300_000);

it('known wrong result: #2670 — the notice bundle retains every source record and translation', () => {
  expect(JSON.parse(inflateRawSync(Buffer.from(packed, 'base64')).toString('utf8'))).toEqual(RESULT_CHANGES);
});
