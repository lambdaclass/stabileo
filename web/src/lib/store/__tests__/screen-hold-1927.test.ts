import { it, expect, beforeEach, afterEach, vi } from 'vitest';
import { modelStore, resultsStore, uiStore, historyStore } from '..';
import { displayedLoads2D } from '../displayed-loads-2d';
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

it.each(['reconnect', 'move'])('known wrong result: #1927 — a held diagram cannot follow a %s with identical IDs', async edit => {
  const r = await solvedPortal();
  const e = modelStore.elements.get(r.elementForces[0]!.elementId)!;
  editE(2);
  expect(resultsStore.screen.held).toBe(true);
  if (edit === 'reconnect') {
    const other = [...modelStore.nodes.keys()].find(n => n !== e.nodeI && n !== e.nodeJ)!;
    modelStore.updateElement(e.id, { nodeJ: other });
  } else {
    const n = modelStore.nodes.get(e.nodeJ)!;
    modelStore.updateNode(n.id, n.x + 1, n.y);
  }
  expect(resultsStore.screen.results).toBeNull();
});

function solvedCantilever3D(): number {
  uiStore.analysisMode = '3d';
  modelStore.clear();
  const base = modelStore.addNode(0, 0, 0), tip = modelStore.addNode(0, 0, 3);
  const member = modelStore.addElement(base, tip, 'frame');
  modelStore.addSupport(base, 'fixed3d');
  modelStore.addNodalLoad3D(tip, 0, 1, 0, 0, 0, 0);
  const r = modelStore.solve3D(false, false, false);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r);
  return member;
}

it.each(['2d'] as const)('a held stress map uses the solved material until a new %s solve', async mode => {
  const { getSectionProps } = await import('../../viewport3d/results-sync');
  let member: number;
  if (mode === '2d') member = (await solvedPortal()).elementForces[0]!.elementId;
  else {
    member = solvedCantilever3D();
  }
  resultsStore.diagramType = 'colorMap';
  const elem = modelStore.elements.get(member)!;
  const editedFy = 2 * (modelStore.materials.get(elem.materialId)!.fy ?? 1);
  const previous = getSectionProps(member)!;
  modelStore.updateMaterial(elem.materialId, { fy: editedFy });
  expect(resultsStore.screen.held).toBe(true);
  expect(getSectionProps(member)).toEqual(previous);
  uiStore.liveCalc = false;
  expect(resultsStore.screen.held).toBe(false);
  expect(getSectionProps(member)!.fy).toBe(editedFy * 1000);
  expect(getSectionProps(member)).not.toEqual(previous);
});

it('known wrong result: #1927 — restoring identical geometry keeps the solved section on a reassigned member', async () => {
  const { getSectionProps } = await import('../../viewport3d/results-sync');
  const r = await solvedPortal();
  const id = r.elementForces[0].elementId;
  const e = modelStore.elements.get(id)!;
  const original = getSectionProps(id);
  whatIf.open();
  whatIf.setMember(id, 'e', 2);
  await vi.waitFor(() => expect(modelStore.elements.get(id)!.materialId).not.toBe(e.materialId));
  expect(resultsStore.results).toBeNull();
  expect(resultsStore.screen.results).toBe(r);
  expect(getSectionProps(id)).toEqual(original);
});

it('#1927 a planar free body stays open through a live re-solve with its new loads and reactions', async () => {
  const previous = await solvedPortal();
  const removed = displayedLoads2D()[0]!.data.id;
  resultsStore.diagramType = 'despiece';
  modelStore.removeLoad(removed);
  await runLiveCalc('2d', uiStore.axisConvention3D);
  expect(resultsStore.screen.held).toBe(false);
  expect(resultsStore.screen.diagram).toBe('despiece');
  expect(displayedLoads2D().some(l => l.data.id === removed)).toBe(false);
  const independent = modelStore.solve(false, uiStore.drawPlane2D);
  if (!independent || typeof independent === 'string') throw new Error(String(independent));
  expect(resultsStore.screen.results!.reactions).toEqual(independent.reactions);
  expect(independent.reactions).not.toEqual(previous.reactions);
});

it.each(['shellVonMises', 'shellBending', 'stress'] as const)('#1927 an empty %s contour honors the mesh switch through an edit and its re-solve', async kind => {
  const { meshHidden } = await import('../../viewport3d/shell-members');
  const { viewState } = await import('../view-state.svelte');
  solvedCantilever3D();
  resultsStore.diagramType = 'colorMap';
  resultsStore.colorMapKind = kind;
  resultsStore.stressShowShells = true;
  uiStore.renderMode3D = 'wireframe';
  viewState.shellMesh = 'hide';
  try {
    expect.soft(meshHidden()).toBe(true);
    editE(2);
    expect(meshHidden()).toBe(true);
    await runLiveCalc('3d', uiStore.axisConvention3D);
    expect(resultsStore.results3D).not.toBeNull();
    expect(meshHidden()).toBe(true);
  } finally { viewState.shellMesh = 'auto'; }
});

it('#1927 a spatial free body stays open through a live re-solve with its new loads and reactions', async () => {
  const { loadsSignature } = await import('../../viewport3d/scene-sync');
  solvedCantilever3D();
  resultsStore.diagramType = 'despiece';
  const previous = resultsStore.screen.results3D!.reactions;
  const before = loadsSignature(false);
  const id = modelStore.loads[0]!.data.id;
  modelStore.updateLoad(id, { fy: 2 });
  const independent = modelStore.solve3D(false, false, false);
  if (!independent || typeof independent === 'string') throw new Error(String(independent));
  await runLiveCalc('3d', uiStore.axisConvention3D);
  expect(resultsStore.screen.held).toBe(false);
  expect(resultsStore.screen.diagram).toBe('despiece');
  expect(loadsSignature(false)).not.toBe(before);
  expect(resultsStore.screen.results3D!.reactions).toEqual(independent.reactions);
  expect(independent.reactions).not.toEqual(previous);
});

it('editing a span clears a standalone influence line with live calculation disabled', () => {
  uiStore.liveCalc = false;
  modelStore.clear();
  const a = modelStore.addNode(0, 0), b = modelStore.addNode(2, 0);
  const member = modelStore.addElement(a, b, 'frame');
  resultsStore.setInfluenceLine({ quantity: 'Rz', targetNodeId: a, points: [{ x: 0, y: 0, elementId: member, t: 0, value: 1 }] });
  expect(resultsStore.influenceLine?.points.length).toBe(1);
  expect(resultsStore.results).toBeNull();
  expect(resultsStore.results3D).toBeNull();
  modelStore.updateNode(b, 4, 0);
  expect(resultsStore.influenceLine).toBeNull();
});

it.each([false, true])('#1927 reaction visibility %s chosen while a re-solve is pending survives it', async requested => {
  await solvedPortal();
  resultsStore.showReactions = !requested;
  editE(2);
  resultsStore.showReactions = requested;
  const r = modelStore.solve(false);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults(r, true);
  resultsStore.restoreView(false);
  expect(resultsStore.screen.showReactions).toBe(requested);
});

it.each(['2d', '3d'] as const)('known wrong result: #1927 hiding the last result survives a live %s solve', async mode => {
  if (mode === '2d') await solvedPortal(); else solvedCantilever3D();
  resultsStore.diagramType = 'axial';
  resultsStore.showReactions = false;
  resultsStore.diagramType = 'none';
  editE(2);
  await runLiveCalc(mode, uiStore.axisConvention3D);
  expect(mode === '2d' ? resultsStore.screen.results : resultsStore.screen.results3D).toBeTruthy();
  expect(resultsStore.screen.showReactions).toBe(false);
  expect(resultsStore.screen.diagram).toBe('none');
});

it.each(['reactions', 'overlay', 'modeShape', 'bucklingMode', 'envelope'] as const)('#1927 after a live-calc edit no %s of the earlier plane solve stays readable or exportable', async scenario => {
  if (scenario === 'envelope') {
    modelStore.clear();
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(2, 0, 0);
    modelStore.addElement(a, b, 'frame');
    modelStore.addSupport(a, 'fixed');
    const dead = modelStore.addLoadCase('Export dead', 'D');
    modelStore.addNodalLoad(b, 0, -2, 0, dead);
    modelStore.addCombination('One', [{ caseId: dead, factor: 1 }]);
    modelStore.addCombination('Two', [{ caseId: dead, factor: 2 }]);
    const r = modelStore.solveCombinations(false);
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setCombinationResults(r.perCase, r.perCombo, r.envelope);
    resultsStore.activeView = 'envelope';
    resultsStore.diagramType = 'moment';
    expect(resultsStore.envelope).not.toBeNull();
  } else {
    const r = await solvedPortal();
    const modes = [1, 2].map(n => ({ displacements: r.displacements.map(d => ({ ...d, ux: n * d.nodeId })) }));
    if (scenario === 'reactions') { resultsStore.diagramType = 'none'; resultsStore.showReactions = true; }
    if (scenario === 'overlay') resultsStore.setOverlay({ ...r, elementForces: r.elementForces.slice(1) }, 'reference load');
    if (scenario === 'modeShape') { resultsStore.setModalResult({ modes } as never); resultsStore.diagramType = 'modeShape'; }
    if (scenario === 'bucklingMode') { resultsStore.setBucklingResult({ modes } as never); resultsStore.diagramType = 'bucklingMode'; }
  }
  editE(2);
  expect(resultsStore.results).toBeNull();
  expect(resultsStore.queryable2D).toBeNull();
  expect(resultsStore.envelope).toBeNull();
  expect(resultsStore.overlayResults).toBeNull();
  expect(resultsStore.modalResult).toBeNull();
  expect(resultsStore.bucklingResult).toBeNull();
  if (resultsStore.screen.held) expect(resultsStore.screen.diagram).not.toMatch(/modeShape|bucklingMode/);
  else expect(resultsStore.screen.results).toBeNull();
});

it.each(['colorMap', 'momentY', 'modeShape', 'bucklingMode'] as const)('#1927 after a live-calc edit no spatial %s of the earlier solve stays readable', diagram => {
  solvedCantilever3D();
  const r = resultsStore.results3D!;
  const modes = [1, 2].map(n => ({ modeNumber: n, frequency: n, loadFactor: n, displacements: r.displacements.map(d => ({ ...d, ux: n * d.nodeId })) }));
  if (diagram === 'modeShape') resultsStore.setModalResult3D({ modes } as never);
  if (diagram === 'bucklingMode') resultsStore.setBucklingResult3D({ modes } as never);
  resultsStore.diagramType = diagram;
  editE(2);
  expect(resultsStore.results3D).toBeNull();
  expect(resultsStore.queryable3D).toBeNull();
  expect(resultsStore.modalResult3D).toBeNull();
  expect(resultsStore.bucklingResult3D).toBeNull();
});
