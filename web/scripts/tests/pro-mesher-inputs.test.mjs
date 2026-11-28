import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { featuresForMode } from '../../config/public-features.mjs';
import { withProductionFeatures } from '../public-features-test-fixture.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixture = '/scripts/tests/fixtures/pro-mesher-inputs.html';

async function startMesher(server) {
  await server.listen();
  await server.environments.client.warmupRequest('/src/components/pro/ProMesher.svelte');
  await server.environments.client.waitForRequestsIdle();
}

test('the unified PRO mesher validates all drawn boundaries', async (t) => {
  const features = { ...featuresForMode('production'), proPlatesUnified: true };
  await withProductionFeatures(features, async configFile => {
    const server = await createServer({ root, configFile, mode: 'production', server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
    t.after(() => server.close());
    await startMesher(server);
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const url = new URL(fixture, server.resolvedUrls.local[0]);

    async function open() {
      const page = await browser.newPage();
      await page.goto(url.href);
      const mesher = page.getByTestId('mesher');
      await expect(mesher).toBeVisible();
      assert.equal(await page.evaluate(() => window.mesherFixture.unified), true);
      return { page, mesher, outline: page.getByTestId('ms-outline'), apply: page.getByTestId('ms-apply') };
    }

    for (const bad of ['1, 2, 999', '1, 2, 3, 4, typo', '1, 2, 3, 2']) {
      await t.test(`refuses outline ${bad}`, async () => {
        const { page, mesher, outline, apply } = await open();
        try {
          await outline.fill(bad);
          await expect(apply).toBeDisabled();
          await expect(mesher.getByTestId('ms-input-error')).toContainText('Plate outline');
          assert.equal(await page.evaluate(() => window.mesherFixture.area()), 0);
          await outline.fill('1, 2, 3, 4');
          await apply.click();
          assert.equal(await page.evaluate(() => window.mesherFixture.area()), 16);
        } finally {
          await page.close();
        }
      });
    }

    for (const bad of ['5, 6, 999', '5, 6, 7, typo', '5, 6, 7, 6', '']) {
      await t.test(`refuses polygon hole ${JSON.stringify(bad)}`, async () => {
        const { page, mesher, outline, apply } = await open();
        try {
          await outline.fill('1; 2, 3 4');
          await page.getByTestId('ms-add-hole').click();
          await mesher.locator('.ms-hole select').selectOption('polygon');
          const hole = mesher.locator('.ms-hole input');
          await hole.fill(bad);
          await expect(apply).toBeDisabled();
          await expect(mesher.getByTestId('ms-input-error')).toContainText('Plate hole 1');
          assert.equal(await page.evaluate(() => window.mesherFixture.area()), 0);
          const triangular = bad === '5, 6, 999';
          await hole.fill(triangular ? '5, 6, 7' : '5, 6, 7, 8');
          await apply.click();
          expect(await page.evaluate(() => window.mesherFixture.area())).toBeCloseTo(triangular ? 15.5 : 15, 9);
        } finally {
          await page.close();
        }
      });
    }

    await t.test('refuses a circle with a missing coordinate even after a valid polygon hole', async () => {
      const { page, mesher, outline, apply } = await open();
      try {
        await outline.fill('1, 2, 3, 4');
        await page.getByTestId('ms-add-hole').click();
        await mesher.locator('.ms-hole select').selectOption('polygon');
        await mesher.locator('.ms-hole input').fill('5, 6, 7, 8');
        await page.getByTestId('ms-add-hole').click();
        const center = page.getByTestId('ms-hole-center-1');
        await center.fill('3; 3;');
        await expect(apply).toBeDisabled();
        await expect(mesher.getByTestId('ms-input-error')).toContainText('Plate hole 2');
        assert.equal(await page.evaluate(() => window.mesherFixture.area()), 0);
        await center.fill('3; 3; 0');
        await expect(apply).toBeEnabled();
        await apply.click();
        const area = await page.evaluate(() => window.mesherFixture.area());
        assert.ok(area > 0 && area < 15);
      } finally {
        await page.close();
      }
    });
  });
});

test('production imports the IFC wall with its original mesh and fixed base', async (t) => {
  const server = await createServer({ root, mode: 'production', server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL(fixture, server.resolvedUrls.local[0]).href);
  await expect(page.getByTestId('mesher')).toBeVisible();

  const wall = await page.evaluate(async () => {
    const { parseIfc } = await import('/src/lib/ifc/ifc-parser.ts');
    const { IFC_IMPORT_DEFAULTS, replaceWithIfcBuilding } = await import('/src/lib/ifc/ifc-import.ts');
    const { BUILDING_IFC } = await import('/src/lib/ifc/__tests__/building-ifc.ts');
    const { modelStore } = await import('/src/lib/store/index.ts');

    const read = await parseIfc(new TextEncoder().encode(BUILDING_IFC).buffer);
    const building = replaceWithIfcBuilding(read, IFC_IMPORT_DEFAULTS, 'Edificio');
    const group = [...modelStore.model.groups.values()].find(group => group.name === 'M1');
    const quads = group.members.quads ?? [];
    const plates = group.members.plates ?? [];
    const nodes = new Set([
      ...quads.flatMap(id => modelStore.quads.get(id).nodes),
      ...plates.flatMap(id => modelStore.plates.get(id).nodes),
    ]);
    const zOf = id => modelStore.nodes.get(id).z ?? 0;
    const zMin = Math.min(...[...nodes].map(zOf));
    const base = [...nodes].filter(id => Math.abs(zOf(id) - zMin) < 1e-6);
    const held = new Set([...modelStore.supports.values()].filter(support => support.type === 'fixed3d').map(support => support.nodeId));
    return {
      unified: window.mesherFixture.unified,
      skipped: building.skipped,
      quads: quads.length,
      triangles: plates.length,
      base: base.length,
      unsupported: base.filter(id => !held.has(id)),
    };
  });

  assert.deepEqual(wall, { unified: false, skipped: 0, quads: 18, triangles: 0, base: 7, unsupported: [] });
});

for (const unified of [false, true]) {
  test(`PRO mesher places circular outlines and holes in the user frame with unified plates ${unified}`, async (t) => {
    const production = { ...featuresForMode('production'), globalAxes: true, proPlatesUnified: unified };
    await withProductionFeatures(production, async configFile => {
      const server = await createServer({ root, configFile, mode: 'production', server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
      await startMesher(server);
      try {
        const browser = await chromium.launch();
        try {
          const url = new URL(fixture, server.resolvedUrls.local[0]);
          async function openMesher(page, framed) {
            if (framed) {
              await page.addInitScript(() => localStorage.setItem('stabileo-axes', JSON.stringify({ up: '+Y', right: '+X', hand: 'right' })));
            }
            await page.goto(url.href);
            await expect(page.getByTestId('mesher')).toBeVisible();
            assert.equal(await page.evaluate(() => window.mesherFixture.unified), unified);
          }

          async function mesh({ framed, hole, changeUnits = false }) {
            const page = await browser.newPage();
            try {
              await openMesher(page, framed);
              if (hole) {
                await page.getByTestId('ms-outline').fill('1, 2, 3, 4');
                await page.getByTestId('ms-add-hole').click();
                await page.getByTestId('ms-hole-center-0').fill(framed ? '3; 0; -3' : '3; 3; 0');
              } else {
                await page.getByTestId('ms-circle').check();
                await page.getByTestId('ms-center').fill(framed ? '7; 2; -8' : '7; 8; 2');
              }
              if (changeUnits) await page.evaluate(async () => {
                const { uiStore } = await import('/src/lib/store/index.ts');
                uiStore.unitSystem = 'Imperial';
              });
              const apply = page.getByTestId('ms-apply');
              await expect(apply).toBeEnabled();
              await apply.click();
              return await page.evaluate(async () => {
                const { modelStore } = await import('/src/lib/store/index.ts');
                return [...modelStore.quads.values(), ...modelStore.plates.values()].map(shell =>
                  shell.nodes.map(id => {
                    const { x, y, z } = modelStore.nodes.get(id);
                    return [x, y, z ?? 0];
                  })
                );
              });
            } finally {
              await page.close();
            }
          }

          function checkBoundary(cells, hole) {
            const edges = new Map();
            for (const cell of cells) for (const [i, a] of cell.entries()) {
              const b = cell[(i + 1) % cell.length];
              const key = [JSON.stringify(a), JSON.stringify(b)].sort().join('|');
              if (edges.has(key)) edges.delete(key);
              else edges.set(key, [a, b]);
            }
            const boundary = [...edges.values()].flat();
            const onSide = ([x, y]) => x === 0 || x === 4 || y === 0 || y === 4;
            const ring = hole ? boundary.filter(p => !onSide(p)) : boundary;
            const count = hole ? 8 : 40;
            const cx = hole ? 3 : 7, cy = hole ? 3 : 8, radius = hole ? 0.5 : 3;
            const vertices = Array.from({ length: count }, (_, i) => [
              cx + radius * Math.cos(2 * Math.PI * i / count),
              cy + radius * Math.sin(2 * Math.PI * i / count),
              hole ? 0 : 2,
            ]);
            const expected = hole ? vertices.concat(vertices.map((a, i) =>
              a.map((v, j) => (v + vertices[(i + 1) % count][j]) / 2))) : vertices;
            const close = (a, b) => a.every((v, j) => Math.abs(v - b[j]) < 1e-8);
            for (const p of expected) assert.ok(ring.some(q => close(p, q)), `missing boundary point ${p}`);
            for (const p of ring) assert.ok(expected.some(q => close(p, q)), `unexpected boundary point ${p}`);
            if (hole) for (const corner of [[0,0,0], [4,0,0], [4,4,0], [0,4,0]]) {
              assert.ok(boundary.some(p => p.every((v, i) => v === corner[i])));
            }
          }

          await t.test('keeps the physical circles when units change before Apply', async () => {
            for (const hole of [false, true]) checkBoundary(await mesh({ framed: false, hole, changeUnits: true }), hole);
          });

          for (const hole of [false, true]) {
            await t.test(hole ? 'circular hole' : 'circular outline', async () => {
              const canonical = await mesh({ framed: false, hole });
              checkBoundary(canonical, hole);
              assert.ok(canonical.length > 0);
              if (!hole) assert.ok(canonical.flat().every(([, , z]) => z === 2));
              const transformed = await mesh({ framed: true, hole });
              assert.equal(JSON.stringify(transformed) === JSON.stringify(canonical), true, 'applied cell coordinates differ');
            });
          }

          if (unified) {
            await t.test('stores a user-frame offset on the whole plate and its replacement mesh', async () => {
              const page = await browser.newPage();
              try {
                await openMesher(page, true);
                await page.evaluate(() => window.mesherFixture.showPlateSpecifications());
                const spec = page.getByTestId('spec-surfaces');
                await spec.locator('select').first().selectOption('global');
                await spec.getByRole('textbox', { name: 'X', exact: true }).fill('0.1');
                await spec.getByRole('textbox', { name: 'Y', exact: true }).fill('0.2');
                await spec.getByRole('textbox', { name: 'Z', exact: true }).fill('-0.3');
                await spec.getByTestId('shell-offset-apply').click();
                const offsets = await page.evaluate(() => window.mesherFixture.remeshPlate(0.5));
                const canonical = { frame: 'global', x: 0.1, y: 0.3, z: 0.2 };
                assert.deepEqual(offsets.plate, canonical);
                assert.ok(offsets.shells.length > 0);
                for (const offset of offsets.shells) assert.deepEqual(offset, canonical);
              } finally {
                await page.close();
              }
            });
          }
        } finally {
          await browser.close();
        }
      } finally {
        await server.close();
      }
    });
  });
}

test('known wrong result: #1928 the released PRO panel keeps the unmeshed plate refusal after its toast closes', async t => {
  const server = await createServer({ root, mode: 'production', server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL('/scripts/tests/fixtures/pro-solve-panel.html', server.resolvedUrls.local[0]).href);
  await page.waitForFunction(() => typeof window.runPanelSolve === 'function');
  await page.evaluate(() => window.runPanelSolve());
  const toast = await page.waitForFunction(() => window.clearSolveToasts());
  const message = await toast.jsonValue();
  assert.match(message, /mesh/i);
  const banner = page.locator('.pro-solve-error');
  await expect(banner).toHaveText(message);
  await expect(banner.getByRole('button')).toHaveCount(0);
});

test('known wrong result: #1928 opening the CIRSOC roof pane preserves a stored occupancy until the operator chooses another', async t => {
  const server = await createServer({ root, mode: 'production', server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const key of ['saved-unknown', 'azotea_privada']) {
    const url = new URL('/scripts/tests/fixtures/roof-occupancy.html', server.resolvedUrls.local[0]);
    url.searchParams.set('key', key);
    await page.goto(url.href);
    await page.waitForFunction(() => typeof window.readRoofChoice === 'function');
    assert.equal(await page.evaluate(() => window.readRoofChoice()), key);
    await expect(page.getByTestId('al-roof-use')).toContainText('§4.8.1');
    await expect(page.getByTestId('al-roof-use')).toContainText('§4.8.2');
    await page.getByTestId('al-roof-occupancy').selectOption('azotea_publica');
    assert.equal(await page.evaluate(() => window.readRoofChoice()), 'azotea_publica');
  }
});

test('known wrong result: #1928 a saved floor occupancy outside the active table needs an explicit choice', async t => {
  const server = await createServer({ root, mode: 'production', server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL('/scripts/tests/fixtures/floor-occupancy.html', server.resolvedUrls.local[0]).href);
  await page.getByTestId('al-nav-live').click();
  const occupancy = page.getByTestId('al-occupancy');
  assert.deepEqual(await occupancy.evaluate(select => [...select.selectedOptions].filter(o => !o.disabled).map(o => o.value)), []);
  await occupancy.selectOption('vivienda');
  await expect(occupancy).toHaveValue('vivienda');
});

test('known wrong result: #2670 ASCE edits preserve stored precision, wind overrides and invalid input', async () => {
  const { withComponent } = await import('../component-browser-fixture.mjs');
  const entry = `
import { mount } from 'svelte';
import Wind from '/src/components/pro/load-codes/asce7/Asce7WindInputs.svelte';
import Seismic from '/src/components/pro/load-codes/asce7/Asce7SeismicInputs.svelte';
import '/src/lib/i18n/full-dictionaries';
import { setLocale, ensureLocale } from '/src/lib/i18n';
setLocale('en');
await ensureLocale('en');
window.edits = [];
mount(Wind, {target: document.body, props: {value: {V: 30, ke: 0.85, kzt: 1.4}, onchange: v => window.edits.push(v)}});
mount(Seismic, {target: document.body, props: {value: {s1: 0.5999996}, onchange: v => window.edits.push(v)}});
`;
  await withComponent('test', entry, async (page, url) => {
    await page.goto(url, { waitUntil: 'commit' });
    const s1 = page.getByTestId('asce7-s1');
    const elevation = page.getByTestId('asce7-wind').locator('label.a7-field').filter({ hasText: 'Ke =' }).locator('input');
    const kzt = page.getByTestId('asce7-wind').getByPlaceholder('1', { exact: true });
    const edits = () => page.evaluate(() => window.edits);
    await s1.focus();
    await s1.press('Tab');
    await elevation.focus();
    await elevation.press('Tab');
    await kzt.fill('1.40');
    await kzt.press('Tab');
    assert.deepEqual(await edits(), []);
    await expect(s1).toHaveValue('0.5999996');
    await kzt.fill('1.4x');
    await kzt.press('Tab');
    await expect(kzt).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('alert')).toContainText('1.4x');
    assert.deepEqual(await edits(), []);
    await kzt.fill('');
    await kzt.press('Tab');
    assert.equal((await edits()).length, 1);
    assert.equal((await edits())[0].kzt, undefined);
    await elevation.fill('30');
    await elevation.press('Tab');
    assert.deepEqual((await edits())[1], { V: 30, kzt: 1.4, groundElevationM: 30, ke: undefined });
  });
});

test('the load family selector retains the active family when a saved role refuses a switch', async () => {
  const { withComponent } = await import('../component-browser-fixture.mjs');
  const entry = `
import { mount } from 'svelte';
import Chooser from '/src/components/pro/load-codes/LoadFamilyChooser.svelte';
import { modelStore } from '/src/lib/store/model.svelte';
import { regulationsStore } from '/src/lib/store/regulations.svelte';
import { defaultRegulations, REGULATIONS_SCHEMA_VERSION } from '/src/lib/codes/roles';
import { loadFamilyOfRegulations } from '/src/lib/codes/families/stacks';
const restored = defaultRegulations();
const save = roles => { modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles }; };
save({ ...restored, concrete: { ...restored.concrete, adapterId: 'unknown-saved-concrete' } });
window.repairRole = () => save(restored);
window.currentFamily = () => loadFamilyOfRegulations(regulationsStore.roles);
window.changes = [];
mount(Chooser, {target: document.body, props: {family: window.currentFamily(), onchange: applied => window.changes.push(applied)}});
`;
  await withComponent('test', entry, async (page, url) => {
    await page.goto(url);
    const select = page.getByTestId('al-family');
    await expect(select).toHaveValue('cirsoc');
    await select.selectOption('us');
    await expect(page.getByTestId('al-family-error')).toBeVisible();
    assert.deepEqual(await page.evaluate(() => [window.currentFamily(), ...window.changes]), ['cirsoc', false]);
    await expect(select).toHaveValue('cirsoc');
    await page.evaluate(() => window.repairRole());
    await select.selectOption('us');
    await expect(select).toHaveValue('us');
    await expect(page.getByTestId('al-family-error')).toHaveCount(0);
    assert.deepEqual(await page.evaluate(() => [window.currentFamily(), ...window.changes]), ['us', false, true]);
  });
});

test('unresolved floor occupancy prevents load generation until the operator chooses a uniform pressure', { skip: 'known wrong result: #2670' }, async t => {
  for (const mode of ['production', 'test']) {
    await t.test(mode, async t => {
      const server = await createServer({ root, mode, server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
      t.after(() => server.close());
      await server.listen();
      const browser = await chromium.launch();
      t.after(() => browser.close());
      for (const key of ['saved-unknown', 'balcon_otros']) {
        await t.test(key, async () => {
          const page = await browser.newPage();
          try {
            const url = new URL('/scripts/tests/fixtures/floor-occupancy.html', server.resolvedUrls.local[0]);
            url.searchParams.set('key', key);
            await page.addInitScript(features => { globalThis.__PUBLIC_FEATURES__ = features; }, featuresForMode(mode));
            await Promise.race([
              page.waitForEvent('pageerror').then(error => { throw error; }),
              page.goto(url.href).then(() => page.getByTestId('al-preview-btn').waitFor()),
            ]);
            await page.getByTestId('al-preview-btn').click();
            const apply = page.getByTestId('al-apply');
            await expect(page.getByTestId('al-blocked')).toBeVisible();
            await expect(apply).toBeDisabled();
            await apply.evaluate(button => button.click());
            assert.deepEqual(await page.evaluate(() => window.floorLoads()), { total: 0, live: [] });
            await page.getByTestId('al-back').click();
            await page.getByTestId('al-nav-live').click();
            await page.getByTestId('al-occupancy').selectOption('vivienda');
            await page.getByTestId('al-preview-btn').click();
            await expect(page.getByTestId('al-preview')).toBeVisible();
            await expect(apply, await page.getByTestId('al-preview').innerText()).toBeEnabled();
            await apply.click();
            await page.waitForFunction(() => window.floorApplyCompleted === true);
            const { live } = await page.evaluate(() => window.floorLoads());
            assert.ok(live.length > 0 && live.every(l => l.beam));
            const resultant = live.reduce((sum, l) => sum + (l.start + l.end) * (l.b - l.a) / 2, 0);
            assert.equal(resultant, -24);
          } finally {
            await page.close();
          }
        });
      }
    });
  }
});
