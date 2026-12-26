/**
 * Times opening CAD files in the CAD wizard of a served build, as a person does: the file picked,
 * until the wizard shows the drawing. Run it against two previews of the same e2e build profile
 * (`make e2e.web.build.production`, then `npx vite preview --port N`) to compare a base with a
 * branch on one machine and browser:
 *
 *   node scripts/cad-bench.mjs --url http://localhost:5301 --runs 7 --out bench.json a.dxf b.dwg …
 *
 * Each run opens a fresh browser context (cold: empty cache, no compiled decoder), opens every
 * file once, then opens the first file again (warm). It records, per file: the time to the drawing
 * shown, main-thread long tasks during the read, the JS heap before and after, the requests made,
 * and, for a DWG, how many decoder downloads and live workers there were. Nothing is sent anywhere.
 */
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args.splice(i, 2)[1] : dflt; };
const url = opt('url');
const runs = Number(opt('runs', '5'));
const out = opt('out', '');
const label = opt('label', url);
const files = args;
if (!url || !files.length) { console.error('usage: node scripts/cad-bench.mjs --url http://localhost:N [--runs 5] [--out f.json] [--label base] file…'); process.exit(2); }

async function boot(context) {
  const page = await context.newPage();
  await page.addInitScript(() => {
    if (sessionStorage.getItem('bench-boot')) return;
    sessionStorage.setItem('bench-boot', '1');
    localStorage.clear();
    localStorage.setItem('stabileo-lang', 'en'); localStorage.setItem('stabileo-lang-manual', '1');
    localStorage.setItem('stabileo-country', 'AR'); localStorage.setItem('stabileo-start-card', 'off');
  });
  const t0 = Date.now();
  await page.goto(`${url}/app/pro?e2e=1`);
  await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 120_000 });
  await page.evaluate(() => {
    window.__benchLong = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__benchLong.push(e.duration); }).observe({ type: 'longtask', buffered: false });
  });
  return { page, bootMs: Date.now() - t0 };
}

async function open(page, cdp, file, requests) {
  const before = requests.length;
  await page.evaluate(() => { window.__benchLong = []; });
  const heap0 = (await cdp.send('Runtime.getHeapUsage')).usedSize;
  const t0 = await page.evaluate(() => performance.now());
  await page.evaluate(() => window.dispatchEvent(new Event('stabileo-import-dxf')));
  await page.getByTestId('cad-file').setInputFiles(file);
  // Either the drawing (its unit selector) or a refusal shows.
  await page.locator('#cad-unit, .dialog .error, [data-testid="cad-load-notice"]').first().waitFor({ timeout: 300_000 });
  const t1 = await page.evaluate(() => performance.now());
  const longTasks = await page.evaluate(() => window.__benchLong.slice());
  const heap1 = (await cdp.send('Runtime.getHeapUsage')).usedSize;
  const refused = await page.locator('.dialog .error').count();
  const targets = (await cdp.send('Target.getTargets')).targetInfos.filter((t) => t.type === 'worker').length;
  const made = requests.slice(before);
  await page.locator('.dialog .close-btn').click();
  return {
    ms: Math.round(t1 - t0), refused: refused > 0,
    longTasks: longTasks.length, longestTaskMs: Math.round(Math.max(0, ...longTasks)), longTaskMs: Math.round(longTasks.reduce((a, b) => a + b, 0)),
    heapBeforeMB: +(heap0 / 1e6).toFixed(1), heapAfterMB: +(heap1 / 1e6).toFixed(1),
    requests: made.length, decoderDownloads: made.filter((u) => /libredwg-web.*\.wasm/.test(u)).length, liveWorkers: targets,
  };
}

const browser = await chromium.launch();
const keyOf = (f) => (files.filter((g) => basename(g) === basename(f)).length > 1 ? `${basename(dirname(f))}/${basename(f)}` : basename(f));
const results = { label, url, runs, when: new Date().toISOString(), files: Object.fromEntries(files.map((f) => [keyOf(f), { cold: [], warm: [] }])), boot: [] };
for (let r = 0; r < runs; r++) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const requests = [];
  context.on('request', (q) => requests.push(q.url()));
  const { page, bootMs } = await boot(context);
  const bootBytes = await page.evaluate(() => performance.getEntriesByType('resource').reduce((a, r) => a + (r.encodedBodySize || 0), 0));
  results.boot.push({ ms: bootMs, requests: requests.length, bytes: bootBytes, decoderDownloads: requests.filter((u) => /libredwg-web.*\.wasm/.test(u)).length });
  const cdp = await context.newCDPSession(page);
  // Alternate the order run by run, so neither end of the list always goes first.
  const order = r % 2 ? [...files].reverse() : files;
  for (const f of order) results.files[keyOf(f)].cold.push(await open(page, cdp, f, requests));
  results.files[keyOf(files[0])].warm.push(await open(page, cdp, files[0], requests));
  await context.close();
  process.stderr.write(`run ${r + 1}/${runs}\n`);
}
await browser.close();
if (out) writeFileSync(out, JSON.stringify(results, null, 1));
const stats = (v) => { const s = [...v].sort((a, b) => a - b); const q = (p) => s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; return { n: s.length, median: q(0.5), p95: q(0.95), min: s[0], max: s.at(-1) }; };
for (const [f, r] of Object.entries(results.files)) {
  console.log(f, 'cold', JSON.stringify(stats(r.cold.map((x) => x.ms))), r.warm.length ? `warm ${JSON.stringify(stats(r.warm.map((x) => x.ms)))}` : '');
}
console.log('boot', JSON.stringify(stats(results.boot.map((b) => b.ms))), 'requests', JSON.stringify(stats(results.boot.map((b) => b.requests))), 'bytes', JSON.stringify(stats(results.boot.map((b) => b.bytes))), 'decoder at boot', results.boot.reduce((a, b) => a + b.decoderDownloads, 0));
