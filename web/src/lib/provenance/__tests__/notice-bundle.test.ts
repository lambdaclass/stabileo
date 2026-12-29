import { expect, it } from 'vitest';
import { setImmediate } from 'node:timers/promises';
import { readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { packResultChangeNotices } from '../../../../scripts/result-change-metadata.mjs';
import { REGISTRY_LOCALES, type ResultChangeRegistry } from '../registry';
import { readRegistry } from '../../../../scripts/result-changes/registry.mjs';
import { sharedBuild, SHARED_PLAIN_BUILD, viteBuild } from '../../utils/__tests__/shared-build';

const SHARED = sharedBuild(SHARED_PLAIN_BUILD);
const source: ResultChangeRegistry = readRegistry();
const RESULT_CHANGES = { ...source, changes: source.changes.map(({ quantities: _, ...record }) => record) };
const { packed } = packResultChangeNotices(source);

it('uses the production notice inventory for the build expectation', () => {
  expect(RESULT_CHANGES.changes.some(change => change.id === 'plates-coarse-as-modelled-meshed'))
    .toBe(true);
});

async function checkLazyNotices(initial: string, allProduct: string, changes: typeof RESULT_CHANGES.changes) {
  const entries = changes.map(change => `id:${JSON.stringify(change.id)},resultsVersion:${change.resultsVersion}`);
  for (const [source, label] of [[allProduct, 'duplicate'], [initial, 'eager']]) {
    for (let at = source.indexOf('id:'); at !== -1; at = source.indexOf('id:', at + 1)) {
      const entry = entries.find(text => source.startsWith(text, at));
      if (entry) throw new Error(`${label} registry entry: ${entry}`);
    }
  }

  // Scan the app once for all translations. A matching prefix only selects candidates
  // for an exact comparison, including matches that cross a yield boundary.
  const width = 12;
  const byPrefix = new Map<string, Set<string>>();
  for (const change of changes) {
    for (const locale of REGISTRY_LOCALES) {
      const explanation = change.explanation[locale];
      for (const text of [explanation, JSON.stringify(explanation).slice(1, -1)]) {
        if (text.length < width) {
          expect(initial.includes(text), `eager notice: ${text}`).toBe(false);
          continue;
        }
        const prefix = text.slice(0, width);
        if (!byPrefix.has(prefix)) byPrefix.set(prefix, new Set());
        byPrefix.get(prefix)!.add(text);
      }
    }
  }
  await setImmediate();
  for (let at = 0; at <= initial.length - width; at++) {
    if (at > 0 && at % 250_000 === 0) await setImmediate();
    const candidates = byPrefix.get(initial.slice(at, at + width));
    if (!candidates) continue;
    for (const text of candidates) {
      if (initial.startsWith(text, at)) throw new Error(`eager notice: ${text}`);
    }
  }
}

it('known wrong result: #2595 — checking localized release notices gives the build runner an event-loop turn', async () => {
  let serviced = false;
  const turn = setImmediate().then(() => { serviced = true; });
  await checkLazyNotices('', '', RESULT_CHANGES.changes.slice(0, 1));
  expect(serviced).toBe(true);
  await turn;
});

it('rejects complete registry entries and literal or escaped explanations, including shared prefixes', async () => {
  const change = RESULT_CHANGES.changes[0];
  const text = 'A translated "notice"';
  const explanation = { ...change.explanation, en: 'A translated example', es: text, pt: 'breve' };
  const check = (initial: string, product = '') => checkLazyNotices(initial, product, [{ ...change, explanation }]);
  const entry = `id:${JSON.stringify(change.id)},resultsVersion:${change.resultsVersion}`;
  await check('A translated excerpt');
  await expect(check('', entry)).rejects.toThrow('duplicate registry entry');
  await expect(check(entry)).rejects.toThrow('eager registry entry');
  await expect(check(' '.repeat(249_999) + text)).rejects.toThrow('eager notice');
  await expect(check(JSON.stringify(text))).rejects.toThrow('eager notice');
  await expect(check('breve')).rejects.toThrow('eager notice');
});

it('loads translated recheck notices outside the static app route closure', async () => {
  const web = resolve(__dirname, '../../../../..', 'web');
  const out = SHARED ?? '.dist-recheck-notice';
  try {
    if (!SHARED) await viteBuild(out, { manifest: true, timeout: 240_000 });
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
