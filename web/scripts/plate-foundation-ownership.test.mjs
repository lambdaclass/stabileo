import assert from 'node:assert/strict';
import { test } from 'node:test';
import { featuresForMode } from '../config/public-features.mjs';
import { withComponent } from './component-browser-fixture.mjs';

const entry = `
import { mount } from 'svelte';
import Panel from '/src/components/pro/ProFoundationSprings.svelte';
import { modelStore, uiStore } from '/src/lib/store/index.ts';
import { applyPlateMeshes, applyPlateMeshesAsync, createPlate, planPlateMesh, plateShellKeys } from '/src/lib/store/physical-plates.ts';
import { serializeProject, deserializeProject } from '/src/lib/store/file.ts';
import { initSolver } from '/src/lib/engine/wasm-solver.ts';
await initSolver();
modelStore.clear();
uiStore.analysisMode = 'pro';
uiStore.unitSystem = 'SI';
const nodes = [[0,0],[2,0],[2,2],[0,2]].map(([x,y]) => modelStore.addNode(x,y,0));
const plate = createPlate({ outline: nodes, materialId: 1, thickness: 0.2 });
const id = plate.id;
const first = applyPlateMeshes([planPlateMesh(id, {size: 2, element: 'quad'})]);
if (first.refused.length) throw Error(JSON.stringify(first));
for (const [i, key] of plateShellKeys(id).entries()) uiStore.selectShell(key, i > 0);
window.springState = () => [...modelStore.supports.values()].map(s => ({node: s.nodeId, x: modelStore.nodes.get(s.nodeId).x, y: modelStore.nodes.get(s.nodeId).y, kz: s.kz, owned: !!s.plateSpring, uplift: !!s.uplift}));
window.refine = async asynchronous => {
  if (asynchronous && !deserializeProject(serializeProject())) throw Error('Could not reopen the spring model');
  const plans = [planPlateMesh(id, {size: 1, element: 'quad'})];
  return asynchronous ? await applyPlateMeshesAsync(plans) : applyPlateMeshes(plans);
};
mount(Panel, {target: document.body});
`;


test('known wrong result: #2670 the foundation form assigns the tributary soil stiffness to every remeshed node', async () => {
  const modulus = 64;
  const checkMesh = (supports, step) => {
    const stations = Array.from({ length: 2 / step + 1 }, (_, index) => index * step);
    const areas = new Map();
    for (const x of stations) for (const y of stations) {
      const width = x === 0 || x === 2 ? step / 2 : step;
      const height = y === 0 || y === 2 ? step / 2 : step;
      areas.set([x, y].join(','), width * height);
    }
    assert.equal(supports.length, areas.size);
    for (const support of supports) {
      const key = [support.x, support.y].join(',');
      assert.ok(areas.has(key), key);
      assert.equal(support.kz, modulus * areas.get(key), key);
      assert.ok(support.owned && support.uplift, key);
      areas.delete(key);
    }
    assert.equal(supports.reduce((total, s) => total + s.kz, 0), 4 * modulus);
  };
  await withComponent('development', entry, async (page, url) => {
    for (const asynchronous of [false, true]) {
      await page.goto(url);
      await page.getByTestId('fs-ks').fill(String(modulus));
      await page.getByTestId('fs-ks').press('Tab');
      await page.getByTestId('fs-apply').click();
      checkMesh(await page.evaluate(() => window.springState()), 2);
      const report = await page.evaluate(asynchronous => window.refine(asynchronous), asynchronous);
      assert.deepEqual(report.refused, []);
      checkMesh(await page.evaluate(() => window.springState()), 1);
    }
  });
});

const propertyLineProject = `
import { mount } from 'svelte';
import Panel from '/src/components/pro/ProFoundationModelPanel.svelte';
import { modelStore, uiStore } from '/src/lib/store/index.ts';
import { serializeProject, deserializeProject } from '/src/lib/store/file.ts';
modelStore.clear();
uiStore.analysisMode = 'pro';
for (const [x, y, side] of [[0.15, 0, 0.3], [0.25, 5, 0.5], [6, 2.5, 0.4]]) {
  const base = modelStore.addNode(x, y, 0);
  const top = modelStore.addNode(x, y, 3);
  const sec = modelStore.addSection({name: 'square', b: side, h: side, a: side ** 2, iz: side ** 4 / 12, iy: side ** 4 / 12, shape:'rect'});
  modelStore.updateElement(modelStore.addElement(base, top, 'frame'), {sectionId: sec});
  modelStore.addSupport(base, 'fixed3d');
}
modelStore.setDesignData({propertyLines: {minX: true}});
if (!deserializeProject(serializeProject())) throw Error('Could not reopen the foundation model');
window.placedAnchors = () => [...modelStore.model.footings.values()].map(f => f.anchor ?? [0, 0]);
mount(Panel, {target: document.body});
`;

for (const mode of ['production', 'development']) {
  test(`known wrong result: #2670 ${mode} footing and pile-cap placement uses the applicable property lines`, async () => {
    const sheets = featuresForMode(mode).proRcSheets;
    await withComponent(mode, propertyLineProject, async (page, url) => {
      for (const kind of ['isolated', 'pileCap']) {
        for (const chooseX of [false, true]) {
          await page.goto(url);
          await page.getByTestId('foundation-kind-' + kind).click();
          const minX = page.getByTestId('foundation-line-minX');
          const initial = await minX.isChecked();
          if (chooseX) await minX.check();
          await page.getByTestId('foundation-line-maxY').check();
          await page.getByTestId('foundation-place').click();
          assert.deepEqual(await page.evaluate(() => window.placedAnchors()), [
            [sheets || chooseX ? -1 : 0, 0], [sheets || chooseX ? -1 : 0, 1], [0, 0],
          ]);
          assert.equal(initial, !!sheets);
        }
      }
    });
  });
}

const plateInventory = `
import { mount } from 'svelte';
import Browser from '/src/components/pro/plates/PlateBrowser.svelte';
import Panel from '/src/components/pro/plates/PlatePanel.svelte';
import { modelStore, uiStore } from '/src/lib/store/index.ts';
import { createPlate, deletePlate } from '/src/lib/store/physical-plates.ts';
modelStore.clear();
uiStore.analysisMode = 'pro';
uiStore.unitSystem = 'SI';
const make = z => {
  const outline = [[0,0],[2,0],[2,2],[0,2]].map(([x,y]) => modelStore.addNode(x,y,z));
  const { id } = createPlate({ outline, materialId: 1, thickness: 0.2 });
  return { id, outline };
};
const low = make(0), high = make(3);
uiStore.selectPlates([high.id]);
const load = modelStore.addGroup('Level pressure', 'floorLoad', {}, { data: { target: { by: 'level', z: 3 }, caseId: 1, q: 1.5, distribution: 'slab' } });
globalThis.inventory = { low: low.id, high: high.id, load, removeHigh: () => deletePlate(high.id), breakLow: () => {
  for (const id of low.outline) modelStore.updateNode(id, modelStore.nodes.get(id).x, 0, 0);
} };
mount(Browser, { target: document.body });
mount(Panel, { target: document.body });
`;

test('level loads, missing outlines and removed levels in the plate inventory', async t => {
  await withComponent('test', plateInventory, async (page, url) => {
    await page.goto(url);
    await page.waitForFunction(() => !!globalThis.inventory);
    const ids = await page.evaluate(() => ({ low: inventory.low, high: inventory.high, load: inventory.load }));
    const row = id => page.getByTestId('plate-row-' + id);
    await t.test('the only load is counted and expanded on its slab', async () => {
      const summary = page.getByTestId('plate-loads-toggle');
      assert.match(await summary.textContent(), /\(1\)/);
      assert.equal(await summary.evaluate(el => el.parentElement.open), true);
      assert.ok(await page.getByTestId('plate-level-load-' + ids.load).isVisible());
    });
    await t.test('removing the filtered level restores the remaining plate', async () => {
      const level = page.getByTestId('plate-filter-level');
      await level.selectOption({ index: 2 });
      assert.equal(await row(ids.low).count(), 0);
      assert.equal(await row(ids.high).count(), 1);
      await page.evaluate(() => inventory.removeHigh());
      assert.equal(await level.count(), 0);
      assert.equal(await row(ids.low).count(), 1);
    });
    await t.test('an unresolved outline has no measured zero area', async () => {
      await page.goto(url);
      const area = row(ids.low).locator('.pb-num').first();
      assert.match(await area.textContent(), /4/);
      await page.evaluate(() => inventory.breakLow());
      assert.equal((await area.textContent()).trim(), '—');
    });
  });
});

const circleEditor = `
import { mount } from 'svelte';
import Panel from '/src/components/pro/ProShellTab.svelte';
import { modelStore, uiStore } from '/src/lib/store/index.ts';
import { applyPlateMeshes, createPlate, physicalPlates, plateShellKeys, planPlateMesh } from '/src/lib/store/physical-plates.ts';
import en from '/src/lib/i18n/locales/en.ts';
import { registerDictionaries, setLocale } from '/src/lib/i18n/store.svelte.ts';
registerDictionaries({ en });
setLocale('en');
modelStore.clear();
uiStore.analysisMode = 'pro';
uiStore.unitSystem = 'SI';
window.circleEditor = {
  prepareOwners: () => {
    for (const [x, name] of [[0,'West plate'],[4,'East plate']]) {
      const outline = [[x,0],[x+2,0],[x+2,2],[x,2]].map(([x,y]) => modelStore.addNode(x,y,0));
      const { id } = createPlate({ outline, materialId: 1, thickness: 0.15, name });
      applyPlateMeshes([planPlateMesh(id)]);
    }
  },
  selectShells: reverse => {
    const ids = physicalPlates().map(p => p.id);
    if (reverse) ids.reverse();
    uiStore.shellPickScope = 'element';
    uiStore.selectPlates([]);
    uiStore.setSelection(new Set(), new Set(), false, new Set(ids.map(id => plateShellKeys(id)[0])));
  },
  selectedPlates: () => physicalPlates().filter(p => uiStore.selectedPlates.has(p.id)).map(p => p.name),
  units: unit => { uiStore.unitSystem = unit; },
  geometry: () => physicalPlates().map(p => p.group.members.nodes.map(id => {
    const n = modelStore.nodes.get(id);
    return [n.x, n.y, n.z];
  })),
};
mount(Panel, { target: document.body });
`;

test('circular plate and hole coordinates keep their physical positions across a units change', async () => {
  await withComponent('test', circleEditor, async (page, url) => {
    await page.goto(url);
    await page.getByTestId('write-plate').click();
    await page.getByTestId('write-corners-circle').click();
    const centre = page.getByTestId('plate-circle-center');
    const hole = page.getByTestId('plate-circle-hole-center');
    await centre.fill('4; 2; 3');
    await page.getByTestId('plate-circle-hole').check();
    await hole.fill('4,5; 2; 3');
    await page.evaluate(() => window.circleEditor.units('Imperial'));
    assert.ok(Math.abs(Number((await centre.inputValue()).split(';')[0]) - 4 / 0.3048) < 0.00001);
    assert.ok(Math.abs(Number((await hole.inputValue()).split(';')[0]) - 4.5 / 0.3048) < 0.00001);
    await page.evaluate(() => window.circleEditor.units('SImm'));
    await hole.fill('5000; 2000; bad');
    await page.evaluate(() => window.circleEditor.units('SI'));
    const submit = page.getByTestId('write-plate-card-submit');
    await submit.click();
    assert.deepEqual(await page.evaluate(() => window.circleEditor.geometry()), []);
    await page.evaluate(() => window.circleEditor.units('SImm'));
    await hole.fill('5000; 2000; 3000');
    await page.evaluate(() => window.circleEditor.units('Imperial'));
    await submit.click();
    const [nodes] = await page.evaluate(() => window.circleEditor.geometry());
    assert.equal(nodes?.length, 16);
    for (const [cx, radius, ring] of [[4, 3, nodes.slice(0, 8)], [5, 0.5, nodes.slice(8)]]) {
      for (const [i, [x, y, z]] of ring.entries()) {
        assert.ok(Math.abs(x - cx - radius * Math.cos(i * Math.PI / 4)) < 1e-9);
        assert.ok(Math.abs(y - 2 - radius * Math.sin(i * Math.PI / 4)) < 1e-9);
        assert.equal(z, 3);
      }
    }
  });
});

test.skip('known wrong result: #2670 selecting the named shell owner only selects that physical plate', async () => {
  await withComponent('test', circleEditor, async (page, url) => {
    await page.goto(url);
    await page.evaluate(() => window.circleEditor.prepareOwners());
    for (const [reverse, name] of [[false, 'West plate'], [true, 'East plate']]) {
      await page.evaluate(reverse => window.circleEditor.selectShells(reverse), reverse);
      const button = page.getByTestId('shell-select-owner');
      assert.match(await button.innerText(), new RegExp(name));
      await button.click();
      assert.deepEqual(await page.evaluate(() => window.circleEditor.selectedPlates()), [name]);
    }
    await page.evaluate(() => window.circleEditor.selectShells(false));
    await page.getByTestId('plates-scope-plate').click();
    assert.deepEqual(await page.evaluate(() => window.circleEditor.selectedPlates()), ['West plate', 'East plate']);
  });
});
