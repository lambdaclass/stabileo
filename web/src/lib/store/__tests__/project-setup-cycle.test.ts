/**
 * Units, decimals and global axes belong to the project: each tab keeps its own, files, links and
 * the autosave carry them, the person's defaults reach only projects created afterwards, and
 * none of it touches the model, its results or its undo history.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';

const storage = vi.hoisted(() => {
  const kept = new Map<string, string>();
  const fake = {
    getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, String(v)); },
    removeItem: (k: string) => { kept.delete(k); }, clear: () => kept.clear(), key: (i: number) => [...kept.keys()][i] ?? null,
    get length() { return kept.size; },
  };
  Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true, writable: true });
  return { kept };
});

import { historyStore, modelStore, resultsStore, tabManager, uiStore } from '..';
import { projectSetup } from '../project-setup.svelte';
import { setProjectStart, START_KEY } from '../project-start';
import {
  acceptAutosavePayload, adoptStoredProject, buildProjectFile, deserializeProject, loadFile, loadProject, loadWorkspaceFromLocalStorage, saveWorkspaceToLocalStorage,
  serializeProject, sessionPayload, snapshotHoldsWork,
} from '../file';
import { gunzipBase64, gzipBase64 } from '../../utils/gzip-base64';
import { applyTemplate, templateFromProject } from '../office-templates';
import { parseTemplate } from '../../model/office-template';
import { regulationsStore } from '../regulations.svelte';
import { codeShareUrl, readCodeFragment } from '../../model/code/share';
import { formatDiagramValue, formatValue } from '../../utils/units';
import { FAMILY_STACKS } from '../../codes/families/stacks';
import type { UnitSystem } from '../../utils/units';

const SYSTEMS: UnitSystem[] = ['SI', 'SImm', 'MKS', 'Imperial'];
const active = () => tabManager.activeTabId!;

beforeEach(async () => {
  storage.kept.clear();
  uiStore.analysisMode = '3d';
  while (tabManager.tabs.length > 1) tabManager.discardTab(tabManager.tabs[1]!.id);
  modelStore.clear({ newProject: true });
  projectSetup.startNew();
  historyStore.clear();
  tabManager.init();
});
afterEach(() => { vi.restoreAllMocks(); });

function portal() {
  modelStore.addNode(0, 0, 0); modelStore.addNode(0, 0, 3); modelStore.addNode(5, 0, 3); modelStore.addNode(5, 0, 0);
  modelStore.addElement(1, 2, 'frame'); modelStore.addElement(2, 3, 'frame'); modelStore.addElement(3, 4, 'frame');
  modelStore.addSupport(1, 'fixed'); modelStore.addSupport(4, 'fixed');
}

describe('two projects open at once', () => {
  it('never mix, whatever the order of changes, switches, new tabs, closings and new defaults', () => {
    type Known = { system: UnitSystem; force: number | null; client: string | undefined; designer: string | undefined };
    const step = fc.oneof(
      fc.record({ do: fc.constant('system' as const), v: fc.constantFrom(...SYSTEMS) }),
      fc.record({ do: fc.constant('decimals' as const), v: fc.option(fc.integer({ min: 0, max: 6 })) }),
      fc.record({ do: fc.constant('client' as const), v: fc.constantFrom('Acme', 'Norte', 'Sur') }),
      fc.record({ do: fc.constant('defaults' as const), v: fc.constantFrom(...SYSTEMS), who: fc.constantFrom('Ana', 'Luis') }),
      fc.record({ do: fc.constant('new' as const) }),
      fc.record({ do: fc.constant('switch' as const), n: fc.nat(5) }),
      fc.record({ do: fc.constant('close' as const), n: fc.nat(5) }),
      fc.record({ do: fc.constant('node' as const) }),
      fc.record({ do: fc.constant('undo' as const) }),
    );
    fc.assert(fc.property(fc.array(step, { minLength: 5, maxLength: 30 }), (steps) => {
      storage.kept.clear();
      while (tabManager.tabs.length > 1) tabManager.discardTab(tabManager.tabs[1]!.id);
      modelStore.clear({ newProject: true }); projectSetup.startNew(); historyStore.clear();
      const known = new Map<string, Known>([[active(), { system: 'SI', force: null, client: undefined, designer: undefined }]]);
      let start: { system: UnitSystem; designer?: string } = { system: 'SI' };
      const check = () => {
        const k = known.get(active())!;
        expect(uiStore.unitSystem).toBe(k.system);
        expect(projectSetup.decimals.force ?? null).toBe(k.force);
        if (k.force !== null) expect(formatDiagramValue(12.3456789, 'force', 'SI')).toMatch(new RegExp(`^12${k.force ? `\\.\\d{${k.force}}` : ''}(\\D|$)`));
        expect(modelStore.projectInfo?.client).toBe(k.client);
        expect(modelStore.projectInfo?.designer?.name).toBe(k.designer);
      };
      for (const s of steps) {
        const here = known.get(active())!;
        if (s.do === 'system') { projectSetup.setSystem(s.v); here.system = s.v; }
        if (s.do === 'decimals') { projectSetup.setDecimals('force', s.v); here.force = s.v; }
        if (s.do === 'client') { modelStore.setProjectInfo({ ...modelStore.projectInfo, client: s.v }); here.client = s.v; }
        if (s.do === 'defaults') { setProjectStart({ units: { system: s.v }, people: { designer: s.who } }); start = { system: s.v, designer: s.who }; }
        if (s.do === 'new' && tabManager.tabs.length < 5) { tabManager.createTab(); known.set(active(), { system: start.system, force: null, client: undefined, designer: start.designer }); }
        if (s.do === 'switch') tabManager.switchTab(tabManager.tabs[s.n % tabManager.tabs.length]!.id);
        if (s.do === 'close' && tabManager.tabs.length > 1) { const id = tabManager.tabs[s.n % tabManager.tabs.length]!.id; tabManager.discardTab(id); known.delete(id); }
        if (s.do === 'node') modelStore.addNode(modelStore.nodes.size, 0, 0);
        if (s.do === 'undo' && modelStore.nodes.size > 0) { modelStore.addNode(99, 9, 9); historyStore.undo(); }
        check();
      }
      for (const id of [...known.keys()]) { tabManager.switchTab(id); check(); }
    }), { numRuns: 60 });
  });

  it('keeps a pending regulation change, and what it would go back to, in its own tab', () => {
    uiStore.analysisMode = 'pro';
    regulationsStore.requestStack(FAMILY_STACKS.cirsoc);
    regulationsStore.applyPending('loadRegulation');
    const applied = regulationsStore.roles.loads.adapterId;
    regulationsStore.requestStack(FAMILY_STACKS.brazil);
    expect(regulationsStore.reviewRequested).not.toBeNull();
    const first = active();
    tabManager.createTab();
    expect(regulationsStore.reviewRequested).toBeNull();
    regulationsStore.cancelPending();
    tabManager.switchTab(first);
    regulationsStore.cancelPending();
    expect(regulationsStore.roles.loads).toMatchObject({ adapterId: applied, state: 'applied' });
  });
});

describe('the choice is beside the model, not in it', () => {
  it('leaves the model, its version, its results and its undo steps alone', async () => {
    portal();
    modelStore.addDistributedLoad(2, -2.4516625, -2.4516625);
    const solved = await modelStore.solve3D(false);
    expect(solved && typeof solved === 'object').toBe(true);
    resultsStore.setResults3D(solved as never);
    const model = JSON.stringify(modelStore.snapshot()), version = modelStore.modelVersion, undo = historyStore.undoCount, results = JSON.stringify(resultsStore.results3D);
    for (const system of SYSTEMS) {
      projectSetup.setSystem(system);
      projectSetup.setDecimals('force', 3);
      projectSetup.setAxes({ up: '-Y', right: '+X', hand: 'right' });
      expect(JSON.stringify(modelStore.snapshot())).toBe(model);
      expect(JSON.stringify(resultsStore.results3D)).toBe(results);
    }
    expect(modelStore.modelVersion).toBe(version);
    expect(historyStore.undoCount).toBe(undo);
  });

  it('solves to the same bits whatever the units are', async () => {
    portal();
    modelStore.addDistributedLoad(2, -7, -7);
    const seen = new Set<string>();
    for (const system of SYSTEMS) { projectSetup.setSystem(system); seen.add(JSON.stringify(await modelStore.solve3D(false))); }
    expect(seen.size).toBe(1);
  });
});

describe('files', () => {
  it('open in the units they were saved in, say so, and leave the other tab and the defaults as they were', () => {
    portal();
    projectSetup.setUnits({ system: 'MKS', decimals: { force: 1 } });
    projectSetup.setAxes({ up: '-Y', right: '+X', hand: 'right' });
    const file = serializeProject();
    const first = active();
    tabManager.createTab();
    const toast = vi.spyOn(uiStore, 'toast');
    expect(deserializeProject(file)).toBe(true);
    expect(projectSetup.capture()).toEqual({ units: { system: 'MKS', decimals: { force: 1 } }, axes: { up: '-Y', right: '+X', hand: 'right' } });
    expect(toast.mock.calls.filter(([, tone]) => tone === 'info').length).toBe(1);
    expect(storage.kept.has(START_KEY)).toBe(false);
    projectSetup.setSystem('Imperial');
    tabManager.switchTab(first);
    expect(uiStore.unitSystem).toBe('MKS');
  });

  it('without units open with the person\'s own, silently, and are saved with them', () => {
    portal();
    projectSetup.setSystem('Imperial');
    const { setup: _s, ...old } = JSON.parse(serializeProject());
    setProjectStart({ units: { system: 'SImm', decimals: { length: 2 } } });
    const toast = vi.spyOn(uiStore, 'toast');
    expect(deserializeProject(JSON.stringify(old))).toBe(true);
    expect(projectSetup.units).toEqual({ system: 'SImm', decimals: { length: 2 } });
    expect(toast.mock.calls.filter(([m]) => /mm|MKS/.test(String(m)))).toEqual([]);
    expect(buildProjectFile().setup?.units).toEqual({ system: 'SImm', decimals: { length: 2 } });
  });

  it('carry the same model whatever the units, so an older version reads the same numbers', () => {
    portal();
    modelStore.addDistributedLoad(2, -2.4516625, -2.4516625);
    const snapshots = SYSTEMS.map((s) => { projectSetup.setSystem(s); return JSON.stringify(JSON.parse(serializeProject()).snapshot); });
    expect(new Set(snapshots).size).toBe(1);
  });

  it('with a broken or unknown choice open with the person\'s own and keep the model', () => {
    portal();
    const file = JSON.parse(serializeProject());
    for (const setup of [null, 7, 'MKS', {}, { units: null }, { units: { system: 'cubits' } }, { units: { system: 5, decimals: 'x' } }]) {
      expect(deserializeProject(JSON.stringify({ ...file, setup }))).toBe(true);
      expect(projectSetup.capture()).toEqual({ units: { system: 'SI' } });
      expect(modelStore.elements.size).toBe(3);
    }
    expect(deserializeProject(JSON.stringify({ ...file, setup: { units: { system: 'MKS', decimals: { force: 99, length: -1, moment: 'a' } }, axes: { up: '+X', right: '+X' } } }))).toBe(true);
    expect(projectSetup.capture()).toEqual({ units: { system: 'MKS', decimals: { force: 8 } } });
  });

  it('undo over an opened file goes back to the units of the project before it, and redo returns', () => {
    portal();
    projectSetup.setSystem('MKS');
    const other = JSON.parse(serializeProject());
    projectSetup.setSystem('Imperial');
    modelStore.addNode(9, 9, 9);
    adoptStoredProject(other.snapshot, 'otro', undefined, { units: { system: 'SImm' } });
    modelStore.addNode(1, 1, 1);
    historyStore.undo();
    expect(uiStore.unitSystem).toBe('SImm');
    historyStore.undo();
    expect(uiStore.unitSystem).toBe('Imperial');
    expect(modelStore.nodes.size).toBe(5);
    historyStore.redo();
    expect(uiStore.unitSystem).toBe('SImm');
    expect(modelStore.nodes.size).toBe(4);
  });
});

describe('the other ways a project travels', () => {
  it('the autosave keeps the choice and restores it', () => {
    portal();
    projectSetup.setUnits({ system: 'Imperial', decimals: { stress: 1 } });
    const accepted = acceptAutosavePayload(JSON.parse(serializeProject()))!;
    expect(accepted.setup?.units).toEqual({ system: 'Imperial', decimals: { stress: 1 } });
    projectSetup.setSystem('SI');
    adoptStoredProject(accepted.snapshot, accepted.name, accepted.analysisMode, accepted.setup);
    expect(projectSetup.units).toEqual({ system: 'Imperial', decimals: { stress: 1 } });
  });

  it('a session file and the stored workspace bring every tab back in its own units and axes, and one from before in the person\'s', async () => {
    portal();
    projectSetup.setUnits({ system: 'MKS', decimals: { force: 1 } });
    tabManager.createTab();
    portal();
    projectSetup.setSystem('Imperial');
    projectSetup.setAxes({ up: '+Y', right: '+X', hand: 'right' });
    const wanted = [{ units: { system: 'MKS', decimals: { force: 1 } } }, { units: { system: 'Imperial' }, axes: { up: '+Y', right: '+X', hand: 'right' } }];
    const now = () => tabManager.tabs.map((tab) => { tabManager.switchTab(tab.id); return projectSetup.capture(); });
    const session = sessionPayload().content;
    expect(saveWorkspaceToLocalStorage()).toBe(true);
    const stored = loadWorkspaceFromLocalStorage()!;
    const reset = () => { while (tabManager.tabs.length > 1) tabManager.discardTab(tabManager.tabs[1]!.id); projectSetup.setSystem('SImm'); };

    reset();
    expect(await loadFile(new File([session], 'sesion.ded'))).toEqual({ type: 'session', count: 2 });
    expect(now()).toEqual(wanted);
    reset();
    tabManager.restoreSession(stored.tabs, stored.activeTabId);
    expect(now()).toEqual(wanted);

    const old = JSON.parse(session) as { tabs: Array<Record<string, unknown>> };
    for (const tab of old.tabs) delete tab.setup;
    setProjectStart({ units: { system: 'SImm' } });
    reset();
    await loadFile(new File([JSON.stringify(old)], 'sesion.ded'));
    setProjectStart({ units: { system: 'Imperial' } });
    expect(now()).toEqual([{ units: { system: 'SImm' } }, { units: { system: 'SImm' } }]);
    projectSetup.setSystem('MKS');
    expect(now()).toEqual([{ units: { system: 'SImm' } }, { units: { system: 'MKS' } }]);
  });

  it('an autosave from before units were the project\'s opens in the person\'s own', () => {
    portal();
    projectSetup.setSystem('Imperial');
    const { setup: _s, ...old } = JSON.parse(serializeProject());
    setProjectStart({ units: { system: 'MKS' } });
    const accepted = acceptAutosavePayload(old)!;
    adoptStoredProject(accepted.snapshot, accepted.name, accepted.analysisMode, accepted.setup);
    expect(projectSetup.units).toEqual({ system: 'MKS' });
    expect(modelStore.elements.size).toBe(3);
  });

  it('an account project travels as the file it is', async () => {
    portal();
    projectSetup.setUnits({ system: 'Imperial', decimals: { moment: 2 } });
    const kept = await gunzipBase64(await gzipBase64(serializeProject()));
    projectSetup.setSystem('SI');
    await loadProject(new File([kept], 'cuenta.ded'));
    expect(projectSetup.units).toEqual({ system: 'Imperial', decimals: { moment: 2 } });
  });

  it('Basic, PRO and the plane view read the same project in the same units', () => {
    portal();
    projectSetup.setUnits({ system: 'MKS', decimals: { length: 3 } });
    projectSetup.setAxes({ up: '+Y', right: '+X', hand: 'right' });
    const setup = projectSetup.capture(), model = JSON.stringify(modelStore.snapshot().nodes);
    for (const mode of ['pro', '3d', '2d', 'pro', '3d'] as const) {
      uiStore.analysisMode = mode;
      expect(projectSetup.capture(), mode).toEqual(setup);
      expect(formatValue(9.80665, 'force', uiStore.unitSystem)).toMatch(/^1(\.0+)?$/);
      expect(JSON.parse(serializeProject()).setup).toEqual(setup);
    }
    expect(JSON.stringify(modelStore.snapshot().nodes)).toBe(model);
  });

  it('a code link carries it, and one from before carries none', () => {
    portal();
    const snapshot = modelStore.snapshot(), setup = { units: { system: 'MKS' as const, decimals: { force: 2 } } };
    const hash = (url: string) => url.slice(url.indexOf('#'));
    const withIt = readCodeFragment(hash(codeShareUrl(snapshot, 'https://x/', setup).url));
    const without = readCodeFragment(hash(codeShareUrl(snapshot, 'https://x/').url));
    expect(withIt.errors).toEqual([]);
    expect(withIt.setup).toEqual(setup);
    expect(without.setup).toBeUndefined();
    expect(JSON.stringify(withIt.snapshot)).toBe(JSON.stringify(without.snapshot));
  });

  it('an office template applies its units and people in the one undo step that takes them back', () => {
    projectSetup.setUnits({ system: 'MKS', decimals: { force: 1 } });
    modelStore.setProjectInfo({ client: 'Acme', job: 'Torre', designer: { name: 'Ana', date: '2026-01-01' } });
    const tpl = parseTemplate(JSON.stringify(templateFromProject('Oficina')));
    expect(tpl.start).toEqual({ units: { system: 'MKS', decimals: { force: 1 } }, people: { designer: 'Ana' } });
    tabManager.createTab();
    const undo = historyStore.undoCount;
    applyTemplate(tpl);
    expect(historyStore.undoCount).toBe(undo + 1);
    expect(projectSetup.units).toEqual({ system: 'MKS', decimals: { force: 1 } });
    expect(modelStore.projectInfo).toEqual({ designer: { name: 'Ana' } });
    historyStore.undo();
    expect(projectSetup.units).toEqual({ system: 'SI' });
    expect(modelStore.projectInfo).toBeUndefined();
  });
});

describe('new projects', () => {
  it('start with the people of the defaults, which are no work to keep by themselves', () => {
    setProjectStart({ people: { designer: 'Ana', checker: 'Luis' } });
    tabManager.createTab();
    expect(modelStore.projectInfo).toEqual({ designer: { name: 'Ana' }, checker: { name: 'Luis' } });
    expect(snapshotHoldsWork(modelStore.snapshot())).toBe(false);
    modelStore.setProjectInfo({ ...modelStore.projectInfo, client: 'Acme' });
    expect(snapshotHoldsWork(modelStore.snapshot())).toBe(true);
  });

  it('an empty canvas being filled keeps the client already stated; a replaced model does not', () => {
    modelStore.setProjectInfo({ client: 'Acme' });
    modelStore.clear();
    expect(modelStore.projectInfo).toEqual({ client: 'Acme' });
    portal();
    modelStore.clear();
    expect(modelStore.projectInfo).toBeUndefined();
  });

  it('an example keeps the tab\'s units', async () => {
    projectSetup.setSystem('MKS');
    await modelStore.loadExample('simply-supported');
    expect(modelStore.elements.size).toBeGreaterThan(0);
    expect(uiStore.unitSystem).toBe('MKS');
    expect(formatValue(9.80665, 'force', 'MKS')).toMatch(/^1(\.0+)?$/);
  });
});
