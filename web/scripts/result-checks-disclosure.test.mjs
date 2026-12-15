import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withComponent } from './component-browser-fixture.mjs';

const solvedShell = `
import { mount } from 'svelte';
import Checks from '/src/components/ResultChecks.svelte';
import { uiStore, modelStore } from '/src/lib/store/index.ts';
import { discretizationStore } from '/src/lib/store/discretization.svelte.ts';
import { certificateStore } from '/src/lib/store/certificate.svelte.ts';
import { solveNow } from '/src/lib/actions/solve.ts';
import { initSolver } from '/src/lib/engine/wasm-solver.ts';
try {
  await initSolver();
  uiStore.analysisMode = 'pro';
  await modelStore.loadExample('rc-qa-diagnostic-shells');
  mount(Checks, {target: document.body});
  globalThis.readChecks = () => ({
    estimate: discretizationStore.estimate.status,
    high: discretizationStore.estimate.estimate?.exceedsThreshold,
    certified: certificateStore.shown(true).certificate?.status,
    applies: discretizationStore.applies(),
  });
  globalThis.outcome = await solveNow();
} catch (error) { globalThis.solveFailure = String(error); }
`;

test('known wrong result: #1928 a coarse-mesh warning opens the published results checks on a solved shell', async () => {
  for (const mode of ['production', 'test']) {
    await withComponent(mode, solvedShell, async (page, url) => {
      await page.goto(url);
      await page.waitForFunction(() => globalThis.solveFailure || (globalThis.readChecks?.().estimate === 'done' && globalThis.readChecks().certified));
      const result = await page.evaluate(() => globalThis.solveFailure ?? globalThis.readChecks());
      assert.deepEqual(result, { estimate: 'done', high: true, certified: 'certified', applies: true });
      const checks = page.getByTestId('result-checks');
      assert.equal(await checks.evaluate(el => el.open), mode === 'production');
      assert.equal(await checks.evaluate(el => el.classList.contains('warn')), mode === 'production');
      if (mode === 'test') {
        assert.equal(await checks.getAttribute('data-flag-level'), 'info');
        await checks.getByTestId('result-checks-toggle').click();
      }
      assert.equal(await checks.getByTestId('discretization-warning').first().isVisible(), true);
    });
  }
});

test('known wrong result: #1928 certificate text uses the result panel’s typography in each profile', async () => {
  for (const mode of ['production', 'test']) {
    await withComponent(mode, solvedShell, async (page, url) => {
      await page.goto(url);
      await page.waitForFunction(() => globalThis.solveFailure || globalThis.readChecks?.().certified);
      const cert = page.getByTestId('certificate-status').first();
      const same = await cert.evaluate((element, release) => {
        const expected = document.createElement('span');
        expected.style.fontSize = release ? '0.66rem' : '12px';
        expected.style.lineHeight = release ? '1.35' : '1.4';
        element.parentElement.append(expected);
        return ['fontSize', 'lineHeight'].every(k => getComputedStyle(expected)[k] === getComputedStyle(element)[k]);
      }, mode === 'production');
      assert.equal(same, true, mode);
    });
  }
});

const manualReduction = `
import { mount, unmount, tick } from 'svelte';
import Details from '/src/components/pro/loads/ProCaseDetails.svelte';
import { modelStore, uiStore } from '/src/lib/store/index.ts';
import { regulationsStore } from '/src/lib/store/regulations.svelte.ts';
import { serializeProject, deserializeProject } from '/src/lib/store/file.ts';
let component, caseId;
globalThis.openReduction = async (workspace, occupancyKey, family, floorsSupported = 6) => {
  if (component) await unmount(component);
  modelStore.clear();
  modelStore.addNode(0, 0);
  uiStore.analysisMode = workspace;
  if (family) {
    const { FAMILY_STACKS } = await import('/src/lib/codes/families/stacks.ts');
    const change = regulationsStore.requestStack(FAMILY_STACKS[family]);
    if (change.kind !== 'needsLoadReview') throw Error(JSON.stringify(change));
    regulationsStore.applyPending('loadRegulation');
  }
  caseId = modelStore.addLoadCase('Office live load', 'L');
  modelStore.updateLoadCaseFields(caseId, { reduction: { ratio: 1, tributaryAreaM2: 80, elementKind: 'interiorColumn', floorsSupported, occupancyKey } });
  if (!deserializeProject(serializeProject())) throw Error('Could not reopen reduction');
  const lc = modelStore.loadCases.find(c => c.id === caseId);
  component = mount(Details, { target: document.body, props: { lc } });
  await tick();
};
globalThis.savedReduction = () => JSON.parse(serializeProject()).snapshot.loadCases.find(c => c.id === caseId).reduction;
globalThis.expectedReduction = async (key, floorsSupported) => {
  const { loadCodeFor } = await import('/src/lib/codes/families/index.ts');
  const code = loadCodeFor(regulationsStore.binding('loads').adapterId), row = code.occupancy(key);
  return code.reduce({ occupancyKey: key, loKNm2: row.uniformKNm2, tributaryAreaM2: 80, elementKind: 'interiorColumn', floorsSupported, noReduction: !!row.noReduction, publicAssembly: false, passengerGarage: false }).lKNm2 / row.uniformKNm2;
};
`;

test('known wrong result: #1928 reopening a case cannot apply a replacement occupancy without a selection', async () => {
  for (const profile of ['production', 'test']) {
    await withComponent(profile, manualReduction, async (page, url) => {
      await page.goto(url);
      await page.waitForFunction(() => typeof globalThis.openReduction === 'function');
      for (const workspace of ['2d', '3d', 'pro']) {
        await page.evaluate(workspace => globalThis.openReduction(workspace, 'archived-use'), workspace);
        const apply = page.getByTestId('cd-red-apply'), select = page.getByTestId('cd-red-occupancy');
        assert.equal(await apply.isDisabled(), true, workspace);
        assert.equal((await page.evaluate(() => globalThis.savedReduction())).occupancyKey, 'archived-use');
        await select.selectOption('vivienda');
        assert.equal(await apply.isEnabled(), true);
        await apply.click();
        const saved = await page.evaluate(() => globalThis.savedReduction());
        assert.equal(saved.occupancyKey, 'vivienda');
        assert.equal(saved.ratio, await page.evaluate(() => globalThis.expectedReduction('vivienda', 6)));
      }
    });
  }
});

test('known wrong result: #1928 a manual TS 498 case applies the reduction for its recorded occupancy row', async () => {
  await withComponent('test', manualReduction, async (page, url) => {
    await page.goto(url);
    await page.waitForFunction(() => typeof globalThis.openReduction === 'function');
    for (const workspace of ['2d', '3d', 'pro']) {
      for (const [key, floors] of [['tr_office', 3], ['tr_office', 4], ['tr_residential', 6], ['tr_shop_small', 6], ['tr_hospital_rooms', 6]]) {
        await page.evaluate(([w, k, n]) => globalThis.openReduction(w, k, 'turkey', n), [workspace, key, floors]);
        const expected = await page.evaluate(([k, n]) => globalThis.expectedReduction(k, n), [key, floors]);
        await page.getByTestId('cd-red-apply').click();
        const saved = await page.evaluate(() => globalThis.savedReduction());
        assert.equal(saved.occupancyKey, key);
        assert.equal(saved.ratio, expected, workspace + ' ' + key + ' ' + floors);
      }
    }
  });
});

test('uncertified results open the checks without a user action', async () => {
  const uncertified = `
    import { mount } from 'svelte';
    import Checks from '/src/components/ResultChecks.svelte';
    import { certificateStore } from '/src/lib/store/certificate.svelte.ts';
    certificateStore.shown = () => ({ status: 'done', certificate: { status: 'uncertified', reason: 'fixture' } });
    mount(Checks, { target: document.body });
  `;
  for (const profile of ['production', 'test']) {
    await withComponent(profile, uncertified, async (page, url) => {
      await page.goto(url);
      const checks = page.getByTestId('result-checks');
      await checks.getByTestId('certificate-status').waitFor({ state: 'attached' });
      assert.equal(await checks.evaluate(el => el.open), true, profile);
      assert.ok(await checks.getByTestId('certificate-status').isVisible());
    });
  }
});

test('opening diagnostics from a failed solve leaves full-screen sheets', async () => {
  const failed = `
    import { mount } from 'svelte';
    import Card from '/src/components/SolveProgressCard.svelte';
    import { fullScreenWorkspace } from '/src/lib/store/fullscreen-workspace.svelte.ts';
    import { solveProgress } from '/src/lib/store/solve-progress.svelte.ts';
    import { uiStore } from '/src/lib/store/index.ts';
    uiStore.analysisMode = 'pro';
    const leave = fullScreenWorkspace.enter(() => leave());
    solveProgress.begin();
    solveProgress.finish({ ok: false, error: 'Refused example', warnings: 0 });
    globalThis.currentView = () => [fullScreenWorkspace.open, uiStore.proActiveTab, solveProgress.now];
    mount(Card, { target: document.body });
  `;
  await withComponent('test', failed, async (page, url) => {
    await page.goto(url);
    await page.getByTestId('solve-progress-done').waitFor();
    const button = page.getByTestId('solve-progress-diagnostics');
    assert.equal(await button.count(), 1);
    await button.click();
    assert.deepEqual(await page.evaluate(() => globalThis.currentView()), [false, 'diagnostics', null]);
  });
});

const savedLiveOccupancy = `
import { mount, unmount } from 'svelte';
import Dialog from '/src/components/pro/ProAutoLoadsDialog.svelte';
import en from '/src/lib/i18n/locales/en.ts';
import { registerDictionaries } from '/src/lib/i18n/store.svelte.ts';
registerDictionaries({ en });
import { modelStore, uiStore } from '/src/lib/store/index.ts';
import { regulationsStore } from '/src/lib/store/regulations.svelte.ts';
import { serializeProject, deserializeProject } from '/src/lib/store/file.ts';
let instance;
globalThis.reopenLive = async occupancyKey => {
  if (instance) await unmount(instance);
  modelStore.clear();
  uiStore.analysisMode = 'pro';
  uiStore.unitSystem = 'SI';
  modelStore.addNode(0, 0);
  regulationsStore.configureRole('loads', { occupancyKey, dialog: { deadRows: [], partitionLive: { on: false, q: 0 } } }, true);
  if (!deserializeProject(serializeProject())) throw Error('could not reopen occupancy');
  instance = mount(Dialog, { target: document.body, props: { open: true, onclose() {} } });
};
`;

test('a saved occupancy without a uniform pressure never displays zero live load', async t => {
  for (const mode of ['production', 'test']) {
    await t.test(mode, async profile => withComponent(mode, savedLiveOccupancy, async (page, url) => {
      await page.goto(url);
      await page.waitForFunction(() => !!globalThis.reopenLive);
      for (const [occupancy, reason] of [['archived-occupancy', 'Unknown occupancy'], ['balcon_otros', '4.11'], ['vivienda', null]]) {
        await profile.test(occupancy, async () => {
          await page.evaluate(key => globalThis.reopenLive(key), occupancy);
          await page.getByTestId('al-nav-live').click();
          const status = await page.getByTestId('live-total').textContent();
          assert.equal(status, await page.getByTestId('al-nav-status-live').textContent());
          if (reason) {
            assert.equal(status.trim(), 'pending');
            assert.ok((await page.getByTestId('al-live-section').textContent()).includes(reason));
            assert.equal(await page.getByTestId('al-partition-live-note').count(), 0);
          } else {
            assert.match(status, /2\.00/);
            assert.equal(await page.getByTestId('al-live-occupancy-error').count(), 0);
          }
        });
      }
    }));
  }
});
