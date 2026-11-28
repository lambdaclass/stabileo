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


test.skip('known wrong result: #2670 the foundation form assigns the tributary soil stiffness to every remeshed node', async () => {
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
