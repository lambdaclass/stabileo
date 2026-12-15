/**
 * Between a live-calc edit and its re-solve the viewports keep drawing the last picture, and
 * nothing else can read it: the store itself is cleared as on any edit.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { modelStore, resultsStore, uiStore, historyStore, verificationStore, tabManager } from '..';
import { buildProjectFile, deserializeProject } from '../file';
import { whatIf } from '../whatif.svelte';
import { runLiveCalc } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import type { AnalysisResults } from '../../engine/types';

async function solvedPortal(): Promise<AnalysisResults> {
  await modelStore.loadExample('portal-frame');
  const r = modelStore.solve(false, uiStore.drawPlane2D);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults(r);
  resultsStore.diagramType = 'moment';
  return resultsStore.results!;
}

function editE(factor: number): void {
  const [id, mat] = [...modelStore.materials.entries()][0];
  modelStore.updateMaterial(id, { e: mat.e * factor });
}

beforeEach(async () => {
  await initSolver();
  whatIf.abandon();
  historyStore.clear();
  uiStore.analysisMode = '2d';
  uiStore.liveCalc = true;
});
afterEach(() => {
  whatIf.abandon();
  uiStore.liveCalc = false;
  resultsStore.clear();
  resultsStore.forgetView();
  modelStore.clear();
});

describe('the picture held for a live re-solve', () => {
  it('is drawn while every store reader sees the results cleared', async () => {
    const shown = await solvedPortal();
    const revision = verificationStore.analysisRevision;
    editE(2);

    expect(resultsStore.results).toBeNull();
    expect(resultsStore.results3D).toBeNull();
    expect(resultsStore.hasAnyResults).toBe(false);
    expect(resultsStore.diagramType).toBe('none');
    expect(resultsStore.getElementForces(shown.elementForces[0].elementId)).toBeUndefined();
    expect(verificationStore.analysisRevision).toBeGreaterThan(revision);

    expect(resultsStore.screen.held).toBe(true);
    expect(resultsStore.screen.results).toBe(shown);
    expect(resultsStore.screen.diagram).toBe('moment');
  });

  it('survives further edits before the re-solve, and gives way to it', async () => {
    const shown = await solvedPortal();
    editE(2);
    editE(1.5);
    expect(resultsStore.screen.results).toBe(shown);

    await runLiveCalc('2d', uiStore.axisConvention3D);
    expect(resultsStore.screen.held).toBe(false);
    expect(resultsStore.screen.results).toBe(resultsStore.results);
    expect(resultsStore.results).not.toBeNull();
    expect(resultsStore.results).not.toBe(shown);
    expect(resultsStore.diagramType).toBe('moment');
  });

  it('follows a diagram picked while the re-solve is pending', async () => {
    await solvedPortal();
    editE(2);
    resultsStore.diagramType = 'shear';
    expect(resultsStore.screen.diagram).toBe('shear');
    resultsStore.diagramType = 'none';
    expect(resultsStore.screen.held).toBe(false);
  });

  it('lets a click read only the drawn diagram over the drawn results, and nothing while held', async () => {
    const shown = await solvedPortal();
    expect(resultsStore.queryable2D).toEqual({ diagram: 'moment', results: shown });
    editE(2);
    resultsStore.diagramType = 'shear';
    expect(resultsStore.screen.held).toBe(true);
    expect(resultsStore.screen.diagram).toBe('shear');
    expect(resultsStore.queryable2D).toBeNull();
    await runLiveCalc('2d', uiStore.axisConvention3D);
    const query = resultsStore.queryable2D;
    expect(query?.diagram).toBe(resultsStore.screen.diagram);
    expect(query?.diagram).toBe('shear');
    expect(query?.results).toBe(resultsStore.screen.results);
    expect(query?.results).not.toBe(shown);
  });

  it('lets a space click read only the drawn diagram over the drawn results, and nothing once they are gone', async () => {
    uiStore.analysisMode = '3d';
    await modelStore.loadExample('3d-portal-frame');
    const r = modelStore.solve3D();
    if (!r || typeof r === 'string') throw Error(String(r));
    resultsStore.setResults3D(r);
    resultsStore.diagramType = 'momentY';
    expect(resultsStore.queryable3D).toEqual({ diagram: resultsStore.screen.diagram, results: resultsStore.screen.results3D });
    expect(resultsStore.queryable3D?.diagram).toBe('momentY');
    expect(resultsStore.queryable2D).toBeNull();
    editE(2);
    expect(resultsStore.queryable3D).toBeNull();
  });

  it('is not taken when live calc is off', async () => {
    await solvedPortal();
    uiStore.liveCalc = false;
    editE(2);
    expect(resultsStore.screen.held).toBe(false);
    expect(resultsStore.screen.results).toBeNull();
    expect(resultsStore.screen.diagram).toBe('none');
  });

  it('is dropped when the re-solve finds a mechanism', async () => {
    await solvedPortal();
    for (const element of modelStore.elements.values()) modelStore.updateElement(element.id, { releaseI: { my: false, mz: true, t: false }, releaseJ: { my: false, mz: true, t: false } });
    expect(resultsStore.screen.held).toBe(true);
    await runLiveCalc('2d', uiStore.axisConvention3D);
    expect(uiStore.liveCalcError).toMatch(/mechanism|singular|unstable|hipostática|mecanismo/i);
    expect(resultsStore.results).toBeNull();
    expect(resultsStore.screen.held).toBe(false);
    expect(resultsStore.screen.results).toBeNull();
  });

  it('is dropped by another project, a tab or file open, and a 3D clear', async () => {
    await solvedPortal();
    editE(2);
    await modelStore.loadExample('portal-frame');
    expect(resultsStore.screen.held).toBe(false);

    await solvedPortal();
    editE(2);
    const file = JSON.stringify(buildProjectFile());
    expect(resultsStore.screen.held).toBe(true);
    expect(deserializeProject(file)).toBe(true);
    expect(resultsStore.screen.results).toBeNull();

    tabManager.init();
    const other = tabManager.activeTabId!;
    tabManager.createTab();
    await solvedPortal();
    editE(2);
    expect(resultsStore.screen.held).toBe(true);
    tabManager.switchTab(other);
    expect(resultsStore.screen.held).toBe(false);

    await solvedPortal();
    editE(2);
    resultsStore.clear3D();
    expect(resultsStore.screen.held).toBe(false);
  });

  it('is not drawn on a model that lost a member it names', async () => {
    const shown = await solvedPortal();
    editE(2);
    expect(resultsStore.screen.results).toBe(shown);
    modelStore.removeElement(shown.elementForces[0].elementId);
    expect(resultsStore.screen.held).toBe(false);
    expect(resultsStore.screen.results).toBeNull();
  });

  it('keeps a detached copy of both member endpoints until a node edit invalidates the diagram', async () => {
    const r = await solvedPortal();
    const member = modelStore.elements.get(r.elementForces[0].elementId)!;
    const endpoints = [member.nodeI, member.nodeJ].map(id => ({ ...modelStore.nodes.get(id)! }));
    editE(2);
    const model = resultsStore.screen.model!;
    expect(endpoints.map(n => model.nodes.get(n.id))).toEqual(endpoints);
    const tip = endpoints[1]!;
    modelStore.updateNode(tip.id, tip.x + 1, tip.y);
    expect(endpoints.map(n => model.nodes.get(n.id))).toEqual(endpoints);
    expect(resultsStore.screen.held).toBe(false);
  });

  it('drops a space reaction on a restraint edit while keeping the unchanged support control', async () => {
    await modelStore.loadExample('3d-portal-frame');
    const r = modelStore.solve3D();
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setResults3D(r);
    resultsStore.diagramType = 'momentY';
    resultsStore.clear({ keepScreen: true });
    expect(resultsStore.screen.held).toBe(true);
    const support = [...modelStore.supports.values()][0]!;
    modelStore.updateSupport(support.id, { type: 'pinned3d' });
    expect(resultsStore.screen.results3D).toBeNull();
    expect(resultsStore.screen.held).toBe(false);
  });

  it('drops reactions when a support moves between existing nodes', async () => {
    await solvedPortal();
    const support = [...modelStore.supports.values()][0]!;
    const free = [...modelStore.nodes.keys()].find(id => ![...modelStore.supports.values()].some(s => s.nodeId === id))!;
    modelStore.updateSupport(support.id, { nodeId: free });
    expect(resultsStore.screen.held).toBe(false);
    expect(resultsStore.screen.results).toBeNull();
  });

  it('is dropped by a plain clear', async () => {
    await solvedPortal();
    editE(2);
    resultsStore.clear();
    expect(resultsStore.screen.held).toBe(false);
  });
});

it('drops the full-span picture after a split that retains the member ID', async () => {
  const r = await solvedPortal();
  const id = r.elementForces[0].elementId;
  modelStore.splitMember(id, [0.5], { keepOriginalId: true });
  expect(resultsStore.screen.held).toBe(false);
  expect(resultsStore.screen.results).toBeNull();
});

it('holds the solved section when a new section modulus is requested', async () => {
  const r = await solvedPortal();
  const member = modelStore.elements.get(r.elementForces[0].elementId)!;
  const section = modelStore.sections.get(member.sectionId)!;
  resultsStore.diagramType = 'colorMap';
  resultsStore.colorMapKind = 'sigmaMax';
  const original = section.iy;
  if (original === undefined) throw new Error('Missing test section inertia');
  modelStore.updateSection(section.id, { iy: original * 2 });
  expect(resultsStore.screen.held).toBe(true);
  expect(resultsStore.screen.model?.sections.get(member.sectionId)?.iy).toBe(original);
  const painted = resultsStore.screen.model?.elements.get(member.id);
  expect(painted).toMatchObject({ id: member.id, nodeI: member.nodeI, nodeJ: member.nodeJ, releaseI: member.releaseI, releaseJ: member.releaseJ });
  expect(painted?.releaseI).not.toBe(member.releaseI);
});

it.each(['2d', '3d'] as const)('keeps the applied loads consistent with the pending %s frame', async mode => {
  uiStore.analysisMode = mode;
  await modelStore.loadExample(mode === '2d' ? 'portal-frame' : '3d-portal-frame');
  const load = modelStore.loads[0];
  const old = JSON.parse(JSON.stringify(modelStore.loads));
  if (mode === '2d') await solvedPortal();
  else {
    const r = modelStore.solve3D();
    if (!r || typeof r === 'string') throw Error(String(r));
    resultsStore.setResults3D(r);
    resultsStore.diagramType = 'momentY';
  }
  modelStore.removeLoad(load.data.id);
  if (mode === '2d') {
    expect(resultsStore.screen.held).toBe(true);
    expect(resultsStore.screen.model).toMatchObject({ loads: old });
  } else {
    expect(resultsStore.screen.held).toBe(false);
    expect(resultsStore.screen.results3D).toBeNull();
  }
});

it.each(['plate', 'quad', 'curved'] as const)('drops a space reaction when only the %s is removed', async kind => {
  uiStore.analysisMode = '3d';
  await modelStore.loadExample('3d-portal-frame');
  const frame = modelStore.solve3D();
  if (!frame || typeof frame === 'string') throw Error(String(frame));
  const nodes = [...modelStore.nodes.keys()].slice(0, 4) as [number, number, number, number];
  const shell = kind === 'plate' ? modelStore.addPlate([nodes[0], nodes[1], nodes[2]], 1, 0.2)
    : modelStore.addQuad(nodes, 1, 0.2, { curved: kind === 'curved' });
  resultsStore.setResults3D(frame);
  resultsStore.diagramType = 'momentY';
  resultsStore.clear({ keepScreen: true });
  expect(resultsStore.screen.held).toBe(true);
  const before = [...modelStore.nodes.keys()];
  if (kind === 'plate') modelStore.removePlate(shell);
  else modelStore.removeQuad(shell);
  expect([...modelStore.nodes.keys()]).toEqual(before);
  expect(resultsStore.screen.results3D).toBeNull();
});

it.each(['quad9s', 'solidShells', 'curvedShells'])('invalidates a space publication when the %s collection changes', async key => {
  uiStore.analysisMode = '3d';
  await modelStore.loadExample('3d-portal-frame');
  const result = modelStore.solve3D();
  if (!result || typeof result === 'string') throw Error(String(result));
  const source = modelStore.model as unknown as Record<string, unknown>;
  const nodes = [...modelStore.nodes.keys()];
  try {
    source[key] = new Map([[7, { id: 7, nodes }]]);
    modelStore.bumpModelVersion();
    resultsStore.setResults3D(result);
    resultsStore.diagramType = 'momentY';
    resultsStore.clear({ keepScreen: true });
    expect(resultsStore.screen.held).toBe(true);
    source[key] = new Map();
    modelStore.bumpModelVersion();
    expect([...modelStore.nodes.keys()]).toEqual(nodes);
    expect(resultsStore.screen.held).toBe(false);
  } finally {
    delete source[key];
  }
});

it.each(['plate', 'quad'] as const)('updates a shell-only %s after a live load edit', async kind => {
  modelStore.clear();
  uiStore.analysisMode = 'pro';
  uiStore.includeSelfWeight = false;
  const nodes = [[0, 0], [2, 0], [2, 1], [0, 1]].slice(0, kind === 'plate' ? 3 : 4).map(([x, y]) => modelStore.addNode(x, y, 0));
  const shell = kind === 'plate' ? modelStore.addPlate([nodes[0], nodes[1], nodes[2]], 1, 0.2)
    : modelStore.addQuad(nodes as [number, number, number, number], 1, 0.2);
  for (const id of nodes.slice(0, 2)) modelStore.addSupport(id, 'fixed3d');
  const pressure = -3;
  const load = () => modelStore.addSurfaceLoad3D(shell, pressure, undefined, { frame: 'global', dir: [0, 0, 1], ...(kind === 'plate' ? { on: 'plate' } : {}) });
  const reaction = () => resultsStore.results3D?.reactions.reduce((sum, r) => sum + r.fz, 0);
  for (const factor of [1, 2]) {
    load();
    await runLiveCalc('pro', uiStore.axisConvention3D);
    expect(reaction(), uiStore.liveCalcError ?? 'No published reactions').toBeCloseTo(-pressure * (kind === 'plate' ? 1 : 2) * factor, 8);
  }
});

it.each(['2d', '3d', 'pro'] as const)('retires the thermal diagram as soon as alpha is edited in %s', async mode => {
  uiStore.analysisMode = mode;
  modelStore.clear();
  const length = 4, temperature = 20, alpha = -5e-6;
  const root = modelStore.addNode(0, 0, 0), tip = modelStore.addNode(length, 0, 0);
  const member = modelStore.addElement(root, tip);
  const material = modelStore.elements.get(member)!.materialId;
  modelStore.addSupport(root, mode === '2d' ? 'fixed' : 'fixed3d');
  modelStore.updateMaterial(material, { alpha });
  modelStore.addThermalLoad(member, temperature);
  const publish = () => {
    if (mode === '2d') {
      const r = modelStore.solve();
      if (!r || typeof r === 'string') throw Error(String(r));
      resultsStore.setResults(r);
    } else {
      const r = modelStore.solve3D();
      if (!r || typeof r === 'string') throw Error(String(r));
      resultsStore.setResults3D(r);
    }
    resultsStore.diagramType = 'deformed';
    return (resultsStore.screen.results ?? resultsStore.screen.results3D)?.displacements.find(d => d.nodeId === tip)?.ux;
  };
  expect(publish()).toBeCloseTo(length * temperature * alpha, 12);
  modelStore.updateMaterial(material, { alpha: 0 });
  expect(resultsStore.screen.results ?? resultsStore.screen.results3D).toBeNull();
  expect(resultsStore.hasAnyResults).toBe(false);
  expect(publish()).toBe(0);
});

it('known wrong result: #2491 keeps only the selected factored plane loads with a reaction picture', async () => {
  await solvedPortal();
  const id = modelStore.addLoadCase('Independent', 'W');
  const node = [...modelStore.nodes.keys()][1];
  modelStore.addNodalLoad(node, 7, 0, 0, id);
  const combo = modelStore.addCombination('Twice W', [{ caseId: id, factor: 2 }]);
  const bundle = modelStore.solveCombinations(false);
  if (!bundle || typeof bundle === 'string') throw Error(String(bundle));
  resultsStore.setCombinationResults(bundle.perCase, bundle.perCombo, bundle.envelope ?? null);
  resultsStore.activeView = 'combo';
  resultsStore.activeComboId = combo;
  resultsStore.showReactions = true;
  resultsStore.diagramType = 'moment';
  const expected = [expect.objectContaining({ data: expect.objectContaining({ nodeId: node, fx: 14 }) })];
  expect.soft(resultsStore.screen.reactionLoads2D).toEqual(expected);
  modelStore.removeLoad(modelStore.loads.at(-1)!.data.id);
  expect(resultsStore.screen.held).toBe(true);
  expect(resultsStore.screen.reactionLoads2D).toEqual(expected);
});

it.each(['abs', 'srss'] as const)('known wrong result: #2491 a plane %s combination cannot cancel opposite loads into a physical state', async method => {
  modelStore.clear();
  const fixed = modelStore.addNode(0, 0), node = modelStore.addNode(4, 0);
  modelStore.addElement(fixed, node);
  modelStore.addSupport(fixed, 'fixed');
  const other = modelStore.addLoadCase('Opposite', 'W');
  modelStore.addNodalLoad(node, 7, 0, 0, 1);
  modelStore.addNodalLoad(node, -7, 0, 0, other);
  const combo = modelStore.addCombination('Opposed', [{ caseId: 1, factor: 1 }, { caseId: other, factor: 1 }]);
  const valid = modelStore.solveCombinations();
  if (!valid || typeof valid === 'string') throw Error(String(valid));
  expect(valid.perCombo.get(combo)?.reactions[0].rx).toBe(0);
  expect(Math.abs(valid.perCase.get(other)!.reactions[0].rx)).toBeCloseTo(7, 10);
  modelStore.updateCombination(combo, { method });
  const { t } = await import('../../i18n');
  expect.soft(modelStore.solveCombinations()).toBe(t('svc.planeMagnitudeUnsupported'));
  resultsStore.setCombinationResults(valid.perCase, valid.perCombo, valid.envelope);
  resultsStore.activeComboId = combo;
  resultsStore.activeView = 'combo';
  expect(resultsStore.screen.reactionLoads2D).toEqual([]);
  expect(resultsStore.results).toBeNull();
  expect(resultsStore.displaySets2D.combos.has(combo)).toBe(false);
  resultsStore.activeView = 'envelope';
  resultsStore.diagramType = 'axial';
  expect(resultsStore.screen.results).toBeNull();
  expect(resultsStore.screen.diagram).toBe('none');
});

it.each(['abs', 'srss'] as const)('#2491 opens a combinations-only plane publication at the first combination its view offers when a %s one precedes it', async method => {
  modelStore.clear();
  resultsStore.clear();
  const fixed = modelStore.addNode(0, 0), node = modelStore.addNode(4, 0);
  modelStore.addElement(fixed, node);
  modelStore.addSupport(fixed, 'fixed');
  modelStore.addNodalLoad(node, 7, -3, 0, 1);
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const magnitude = modelStore.addCombination('Magnitude', [{ caseId: 1, factor: 1 }]);
  const linear = modelStore.addCombination('Linear', [{ caseId: 1, factor: 2 }]);
  const valid = modelStore.solveCombinations();
  if (!valid || typeof valid === 'string') throw Error(String(valid));
  expect([...valid.perCombo.keys()]).toEqual([magnitude, linear]);
  modelStore.updateCombination(magnitude, { method });
  resultsStore.setCombinationResults(new Map(), valid.perCombo, null);
  expect(resultsStore.displaySets2D.combos.has(magnitude)).toBe(false);
  expect(resultsStore.activeView).toBe('combo');
  expect(resultsStore.activeComboId).toBe(linear);
  expect(resultsStore.results).toBe(resultsStore.perCombo.get(linear));
  expect(resultsStore.results!.reactions[0].rx).toBeCloseTo(-14, 10);
});

it('#2491 opens a combinations-only plane publication at its first combination when every one is linear', () => {
  modelStore.clear();
  resultsStore.clear();
  const fixed = modelStore.addNode(0, 0), node = modelStore.addNode(4, 0);
  modelStore.addElement(fixed, node);
  modelStore.addSupport(fixed, 'fixed');
  modelStore.addNodalLoad(node, 7, -3, 0, 1);
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const first = modelStore.addCombination('First', [{ caseId: 1, factor: 1 }]);
  modelStore.addCombination('Second', [{ caseId: 1, factor: 2 }]);
  const valid = modelStore.solveCombinations();
  if (!valid || typeof valid === 'string') throw Error(String(valid));
  resultsStore.setCombinationResults(new Map(), valid.perCombo, null);
  expect(resultsStore.activeView).toBe('combo');
  expect(resultsStore.activeComboId).toBe(first);
  expect(resultsStore.results).toBe(resultsStore.perCombo.get(first));
  expect(resultsStore.results!.reactions[0].rx).toBeCloseTo(-7, 10);
});

it.each(['basic', 'global', 'live'] as const)('known wrong result: #2491 keeps the selected plane combination unavailable after its removal through %s', async entry => {
  const { solveNow } = await import('../../actions/solve');
  const { runGlobalSolve } = await import('../../engine/live-calc');
  try {
    await solvedPortal();
    uiStore.loadCasesEnabled = true;
    const combo = modelStore.addCombination('Selected', [{ caseId: 1, factor: 2 }]);
    expect((await solveNow()).ok).toBe(true);
    resultsStore.activeComboId = combo;
    resultsStore.activeView = 'combo';
    resultsStore.diagramType = 'moment';
    expect(resultsStore.results).not.toBeNull();
    modelStore.removeCombination(combo);
    if (entry === 'live') await runLiveCalc('2d', uiStore.axisConvention3D);
    else expect((await (entry === 'basic' ? solveNow() : runGlobalSolve())).ok).toBe(true);
    expect(resultsStore.activeView).toBe('combo');
    expect(resultsStore.activeComboId).toBe(combo);
    expect(resultsStore.results).toBeNull();
  } finally { uiStore.loadCasesEnabled = false; }
});

it.each(['case', 'combo'] as const)('known wrong result: #2491 requesting a missing %s while waiting retires the earlier picture and restores the new scope', async scope => {
  await solvedPortal();
  resultsStore.clear({ keepScreen: true });
  expect(resultsStore.screen.held).toBe(true);
  if (scope === 'case') resultsStore.activeCaseId = 777;
  else { resultsStore.activeView = 'combo'; resultsStore.activeComboId = 777; }
  expect.soft(resultsStore.screen.results).toBeNull();
  await runLiveCalc('2d', uiStore.axisConvention3D);
  expect.soft(scope === 'case' ? resultsStore.activeCaseId : resultsStore.activeComboId).toBe(777);
  expect(resultsStore.results).toBeNull();
});

it('known wrong result: #2491 a refused base cannot redirect a missing plane case to the first healthy case', async () => {
  const { solveNow } = await import('../../actions/solve');
  const base = await solvedPortal();
  uiStore.loadCasesEnabled = true;
  const other = modelStore.addLoadCase('Independent', 'W');
  modelStore.addCombination('Wind', [{ caseId: other, factor: 1 }]);
  resultsStore.setResults(base);
  resultsStore.activeCaseId = 777;
  resultsStore.clear();
  const diagnostic = { code: 'known_issue', severity: 'error', phase: 'BU-BOUND', value: 741, message: 'ENGINE' } as const;
  const solve = vi.spyOn(modelStore, 'solve').mockReturnValueOnce({ ...base, structuredDiagnostics: [diagnostic] });
  try {
    expect((await solveNow()).ok).toBe(true);
    expect(solve).toHaveBeenCalledOnce();
    expect(resultsStore.singleResults).toBeNull();
    expect(resultsStore.displaySets2D.cases.size).toBeGreaterThan(0);
    const { render } = await import('svelte/server');
    const { default: Picker } = await import('../../../components/toolbar/ResultsViewPicker.svelte');
    const compare = render(Picker, { props: { showsSecondary: true } }).body.split('</select>')[1]!;
    expect(compare).toContain('value="case_' + other + '"');
    expect(compare).not.toContain('<option value="single">');
    expect(resultsStore.activeCaseId).toBe(777);
    expect(resultsStore.results).toBeNull();
  } finally {
    solve.mockRestore();
    uiStore.loadCasesEnabled = false;
  }
});

it.each(['basic', 'global', 'live'])('known wrong result: #2491 %s publishes independent plane cases without combinations', async entry => {
  modelStore.clear();
  uiStore.loadCasesEnabled = true;
  try {
    const root = modelStore.addNode(0, 0), tip = modelStore.addNode(4, 0);
    modelStore.addElement(root, tip);
    modelStore.addSupport(root, 'fixed');
    const wind = modelStore.addLoadCase('Wind', 'W');
    modelStore.addNodalLoad(tip, 0, -11, 0, 1);
    modelStore.addNodalLoad(tip, 7, 0, 0, wind);
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    if (entry === 'basic') expect((await (await import('../../actions/solve')).solveNow()).ok).toBe(true);
    else if (entry === 'global') expect((await (await import('../../engine/live-calc')).runGlobalSolve()).ok).toBe(true);
    else await runLiveCalc('2d', uiStore.axisConvention3D);
    for (const [id, rx, rz] of [[1, 0, 11], [wind, -7, 0]]) {
      resultsStore.activeCaseId = id;
      expect(resultsStore.results?.reactions[0].rx).toBeCloseTo(rx, 10);
      expect(resultsStore.results?.reactions[0].rz).toBeCloseTo(rz, 10);
    }
    expect(resultsStore.perCombo.size).toBe(0);
    expect(resultsStore.envelope).toBeNull();
  } finally { uiStore.loadCasesEnabled = false; }
});
