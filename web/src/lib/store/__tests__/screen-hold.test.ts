/**
 * Between a live-calc edit and its re-solve the viewports keep drawing the last picture, and
 * nothing else can read it: the store itself is cleared as on any edit.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { modelStore, resultsStore, uiStore, historyStore, verificationStore } from '..';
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
    for (const s of [...modelStore.supports.values()]) modelStore.updateSupport(s.id, { type: 'rollerX' });
    expect(resultsStore.screen.held).toBe(true);
    await runLiveCalc('2d', uiStore.axisConvention3D);
    expect(uiStore.liveCalcError).toBeTruthy();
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
    resultsStore.forgetView();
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

  it('is dropped by a plain clear', async () => {
    await solvedPortal();
    editE(2);
    resultsStore.clear();
    expect(resultsStore.screen.held).toBe(false);
  });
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

it('known wrong result: #1927 — reactions alone remain drawn through a live solve', async () => {
  const r = await solvedPortal();
  resultsStore.diagramType = 'none';
  resultsStore.showReactions = true;
  editE(2);
  expect(resultsStore.screen.results).toBe(r);
  expect(resultsStore.screen.showReactions).toBe(true);
  expect(resultsStore.screen.diagram).toBe('none');
  await runLiveCalc('2d', uiStore.axisConvention3D);
  expect(resultsStore.screen.held).toBe(false);
  expect(resultsStore.screen.results).not.toBeNull();
  expect(resultsStore.screen.diagram).toBe('none');
  expect(resultsStore.screen.showReactions).toBe(true);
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

it.each(['2d', '3d'] as const)('a held stress map uses the solved material until a new %s solve', async mode => {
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

it.each(['reconnect', 'move'])('drops a held 3D diagram on a %s with identical IDs', edit => {
  const id = solvedCantilever3D();
  const solved = resultsStore.results3D;
  resultsStore.diagramType = 'momentY';
  editE(2);
  expect(resultsStore.screen.held).toBe(true);
  expect(resultsStore.screen.diagram).toBe('momentY');
  expect(resultsStore.screen.results3D).toBe(solved);
  const member = modelStore.elements.get(id)!;
  if (edit === 'reconnect') modelStore.updateElement(id, { nodeI: member.nodeJ, nodeJ: member.nodeI });
  else {
    const node = modelStore.nodes.get(member.nodeJ)!;
    modelStore.updateNode(node.id, node.x, node.y, (node.z ?? 0) + 1);
  }
  expect(resultsStore.screen.results3D).toBeNull();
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

it('known wrong result: #1927 — a held spatial diagram retains its comparison forces, coordinates and stiffness settings', () => {
  const member = solvedCantilever3D();
  const r = resultsStore.results3D!;
  resultsStore.diagramType = 'momentZ';
  resultsStore.setOverlay3D(r, 'reference');
  const overlay = resultsStore.overlayResults3D;
  const node = modelStore.elements.get(member)!.nodeJ;
  const z = modelStore.nodes.get(node)!.z;
  const shear = modelStore.analysis?.shearDeformation;
  modelStore.setAnalysis({ shearDeformation: 'none' });
  resultsStore.clear({ keepScreen: true });
  expect(resultsStore.screen.overlayResults3D).toBe(overlay);
  expect(resultsStore.screen.model?.nodes.get(node)?.z).toBe(z);
  expect(resultsStore.screen.model?.analysis.shearDeformation).toBe(shear);
});

it.each(['modeShape', 'bucklingMode'] as const)('known wrong result: #1927 — a held %s keeps the selected displacement field', dt => {
  solvedCantilever3D();
  const r = resultsStore.results3D!;
  const modes = [1, 2].map(n => ({ modeNumber: n, frequency: n, loadFactor: n, displacements: r.displacements.map(d => ({ ...d, ux: n * d.nodeId })) }));
  if (dt === 'modeShape') resultsStore.setModalResult3D({ modes } as never);
  else resultsStore.setBucklingResult3D({ modes } as never);
  if (dt === 'modeShape') resultsStore.activeModeIndex = 1;
  else resultsStore.activeBucklingMode = 1;
  editE(2);
  expect(resultsStore.screen.diagram).toBe(dt);
  expect(resultsStore.screen.modeDisplacements).toEqual(modes[1]!.displacements);
});

it.each(['modeShape', 'bucklingMode'] as const)('known wrong result: #1927 — a plane %s keeps its selected mode while held', async diagram => {
  const result = await solvedPortal();
  const modes = [1, 2].map(n => ({ displacements: result.displacements.map(d => ({ ...d, ux: n * d.nodeId })) }));
  if (diagram === 'modeShape') resultsStore.setModalResult({ modes } as never);
  else resultsStore.setBucklingResult({ modes } as never);
  if (diagram === 'modeShape') resultsStore.activeModeIndex = 1;
  else resultsStore.activeBucklingMode = 1;
  editE(2);
  expect(resultsStore.screen.diagram).toBe(diagram);
  expect(resultsStore.screen.planarMode?.displacements).toEqual(modes[1]!.displacements);
});

it('known wrong result: #1927 — the held free body keeps the loads and supports of its reactions', async () => {
  const shown = await solvedPortal();
  resultsStore.diagramType = 'despiece';
  const loads = displayedLoads2D().map(l => l.data.id);
  const [supportId] = modelStore.supports.keys();
  expect(loads.length).toBeGreaterThan(0);
  expect(shown.reactions.length).toBeGreaterThan(0);
  modelStore.removeLoad(loads[0]);
  modelStore.removeSupport(supportId);
  expect(resultsStore.screen.held).toBe(true);
  expect(resultsStore.screen.diagram).toBe('despiece');
  expect(resultsStore.screen.results?.reactions).toEqual(shown.reactions);
  expect(displayedLoads2D().map(l => l.data.id)).toEqual(loads);
  expect(resultsStore.screen.model?.supports.has(supportId)).toBe(true);
  resultsStore.releaseScreen();
  expect(displayedLoads2D().some(l => l.data.id === loads[0])).toBe(false);
  expect(modelStore.supports.has(supportId)).toBe(false);
});

it('known wrong result: #1927 — review keeps member labels and point probes on the displayed solve', async () => {
  const result = await solvedPortal();
  editE(2);
  const member = result.elementForces[0];
  expect(resultsStore.screen.results?.elementForces.find(f => f.elementId === member.elementId)).toEqual(member);
  expect(resultsStore.getElementForces(member.elementId)).toBeUndefined();
  const { readFileSync } = await import('node:fs');
  const viewport = readFileSync(new URL('../../../components/Viewport.svelte', import.meta.url), 'utf8');
  expect.soft(viewport.slice(viewport.indexOf('function drawMemberValueLabel'), viewport.indexOf('function drawDeformedValues'))).not.toContain('modelStore.model');
  expect.soft(viewport).not.toContain('const n = modelStore.model.nodes.get(nodeId), d = byId.get(nodeId)');
  expect(viewport).not.toMatch(/resultsStore\.get(?:ElementForces|Reaction|Displacement)\(/);
});

it('known wrong result: #1927 — a held planar comparison retains both forces and label', async () => {
  const primary = await solvedPortal();
  const comparison = { ...primary, elementForces: primary.elementForces.slice(1) };
  resultsStore.setOverlay(comparison, 'reference load');
  const overlay = resultsStore.overlayResults;
  editE(2);
  expect(resultsStore.overlayResults).toBeNull();
  expect(resultsStore.screen.results).toBe(primary);
  expect(resultsStore.screen.overlayResults).toBe(overlay);
  expect(resultsStore.screen.overlayLabel).toBe('reference load');
});

it('known wrong result: #1927 — a renewed planar free body displays its new loads and reactions', async () => {
  const previous = await solvedPortal();
  const removed = displayedLoads2D()[0]!.data.id;
  resultsStore.diagramType = 'despiece';
  modelStore.removeLoad(removed);
  expect(displayedLoads2D().some(l => l.data.id === removed)).toBe(true);
  await runLiveCalc('2d', uiStore.axisConvention3D);
  expect(resultsStore.screen.held).toBe(false);
  expect(resultsStore.screen.diagram).toBe('despiece');
  expect(displayedLoads2D().some(l => l.data.id === removed)).toBe(false);
  const independent = modelStore.solve(false, uiStore.drawPlane2D);
  if (!independent || typeof independent === 'string') throw new Error(String(independent));
  expect(resultsStore.screen.results!.reactions).toEqual(independent.reactions);
  expect(independent.reactions).not.toEqual(previous.reactions);
});

it.each(['curvature', 'connectivity'])('known wrong result: #1927 — shell %s invalidates a held field', kind => {
  const member = solvedCantilever3D();
  const base = modelStore.elements.get(member)!.nodeI;
  const nodes: [number, number, number, number] = [base, modelStore.addNode(2, 0, 0), modelStore.addNode(2, 2, 0), modelStore.addNode(0, 2, 0)];
  const quad = modelStore.addQuad(nodes, 1, 0.2, { curved: true });
  modelStore.addSupport(nodes[3], 'fixed3d');
  modelStore.addSurfaceLoad3D(quad, 2);
  const result = modelStore.solve3D(false, false, true);
  if (!result || typeof result === 'string') throw new Error(String(result));
  expect(result.quadStresses?.some(s => s.elementId === quad && s.vonMises > 0)).toBe(true);
  resultsStore.setResults3D(result);
  resultsStore.diagramType = 'colorMap';
  resultsStore.colorMapKind = 'shellVonMises';
  editE(2);
  expect(resultsStore.screen.held).toBe(true);
  if (kind === 'curvature') modelStore.setQuadCurved(quad, false);
  else modelStore.updateQuadNodes(quad, [nodes[1], nodes[0], nodes[3], nodes[2]]);
  expect(resultsStore.screen.held).toBe(false);
});

it.each(['shellVonMises', 'shellBending', 'stress'] as const)('known wrong result: #1927 — an empty %s contour honors the mesh switch', async kind => {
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
    expect(resultsStore.screen.held).toBe(true);
    expect(meshHidden()).toBe(true);
  } finally { viewState.shellMesh = 'auto'; }
});

it('known wrong result: #1927 — spatial free-body loads and reactions advance together', async () => {
  const { loadsSignature } = await import('../../viewport3d/scene-sync');
  solvedCantilever3D();
  resultsStore.diagramType = 'despiece';
  const previous = resultsStore.screen.results3D!.reactions;
  const before = loadsSignature(false);
  const id = modelStore.loads[0]!.data.id;
  modelStore.updateLoad(id, { fy: 2 });
  expect(resultsStore.screen.held).toBe(true);
  expect(loadsSignature(false)).toBe(before);
  expect(resultsStore.screen.results3D!.reactions).toEqual(previous);
  const independent = modelStore.solve3D(false, false, false);
  if (!independent || typeof independent === 'string') throw new Error(String(independent));
  await runLiveCalc('3d', uiStore.axisConvention3D);
  expect(resultsStore.screen.held).toBe(false);
  expect(resultsStore.screen.diagram).toBe('despiece');
  expect(loadsSignature(false)).not.toBe(before);
  expect(resultsStore.screen.results3D!.reactions).toEqual(independent.reactions);
  expect(independent.reactions).not.toEqual(previous);
});

it.each(['momentY', 'momentZ'] as const)('known wrong result: #1927 — a section turn releases held %s', diagram => {
  const id = solvedCantilever3D();
  const section = modelStore.sections.get(modelStore.elements.get(id)!.sectionId)!;
  expect(section.iy).not.toBe(section.iz);
  resultsStore.diagramType = diagram;
  editE(2);
  expect(resultsStore.screen.held).toBe(true);
  modelStore.updateSection(section.id, { rotation: 90 });
  expect(resultsStore.screen.held).toBe(false);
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
it('known wrong result: #1927 — changing only shell thickness releases its nonzero stress contour', () => {
  const member = solvedCantilever3D();
  const base = modelStore.elements.get(member)!.nodeI;
  const nodes: [number, number, number, number] = [base, modelStore.addNode(2, 0, 0), modelStore.addNode(2, 2, 0), modelStore.addNode(0, 2, 0)];
  const quad = modelStore.addQuad(nodes, 1, 0.2, { curved: true });
  modelStore.addSupport(nodes[3], 'fixed3d');
  modelStore.addSurfaceLoad3D(quad, 2);
  const result = modelStore.solve3D(false, false, true);
  if (!result || typeof result === 'string') throw new Error(String(result));
  expect(result.quadStresses?.some(s => s.elementId === quad && s.vonMises > 0)).toBe(true);
  resultsStore.setResults3D(result);
  resultsStore.diagramType = 'colorMap';
  resultsStore.colorMapKind = 'shellVonMises';
  editE(2);
  expect(resultsStore.screen.held).toBe(true);
  modelStore.updateQuad(quad, { thickness: modelStore.quads.get(quad)!.thickness * 2 });
  expect(resultsStore.screen.held).toBe(false);
});


it.each(['worker', 'sync'])('known wrong result: #1927 — the %s free body retains the solved weight setting', async entry => {
  const before = uiStore.includeSelfWeight;
  try {
    await modelStore.loadExample('cantilever-point');
    uiStore.includeSelfWeight = true;
    const r = entry === 'sync' ? modelStore.solve(false) : await modelStore.solveAsync(false);
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setResults(r);
    resultsStore.diagramType = 'despiece';
    editE(2);
    expect(resultsStore.screen.held).toBe(true);
    expect(displayedLoads2D().map(l => l.type)).toEqual(['nodal']);
    const load = displayedLoads2D()[0]!;
    if (load.type !== 'nodal') throw new Error('missing tip force');
    expect(r.reactions.reduce((sum, row) => sum + row.rz, 0)).toBeCloseTo(-load.data.fz, 8);
  } finally { uiStore.includeSelfWeight = before; }
});

it.each([false, true])('known wrong result: #1927 — reaction visibility %s survives a pending solve', async requested => {
  await solvedPortal();
  resultsStore.showReactions = !requested;
  editE(2);
  resultsStore.showReactions = requested;
  expect.soft(resultsStore.screen.showReactions).toBe(requested);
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

it('hiding reactions during a pending solve releases a reaction-only hold and its loads', async () => {
  await solvedPortal();
  resultsStore.diagramType = 'none';
  resultsStore.showReactions = true;
  const nodal = displayedLoads2D().find(l => l.type === 'nodal')!;
  expect(nodal).toBeDefined();
  const before = (nodal.data as { fx: number; fz: number }).fx;
  const edited = before === 0 ? 7 : 2 * before;
  modelStore.updateLoad(nodal.data.id, { fx: edited });
  expect(resultsStore.screen.held).toBe(true);
  expect((displayedLoads2D().find(l => l.data.id === nodal.data.id)!.data as { fx: number }).fx).toBe(before);
  resultsStore.showReactions = false;
  expect(resultsStore.screen.held).toBe(false);
  expect(resultsStore.screen.results).toBeNull();
  expect((displayedLoads2D().find(l => l.data.id === nodal.data.id)!.data as { fx: number }).fx).toBe(edited);
});

it('hiding reactions keeps a hold that still draws a diagram', async () => {
  await solvedPortal();
  resultsStore.showReactions = true;
  editE(2);
  expect(resultsStore.screen.held).toBe(true);
  resultsStore.showReactions = false;
  expect(resultsStore.screen.held).toBe(true);
  expect(resultsStore.screen.diagram).toBe('moment');
  expect(resultsStore.screen.showReactions).toBe(false);
});

it('known wrong result: #1927 — an export during a hold takes its envelope and mode from the live solve', async () => {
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
  expect(resultsStore.screenFor(true).envelopeActive).toBe(true);
  editE(2);

  expect(resultsStore.screen.held).toBe(true);
  expect(resultsStore.screen.envelopeActive).toBe(true);
  expect(resultsStore.screen.fullEnvelope).not.toBeNull();
  expect(resultsStore.screenFor(false).fullEnvelope).toBe(resultsStore.screen.fullEnvelope);
  const live = resultsStore.screenFor(true);
  expect(live.results).toBeNull();
  expect(live.envelopeActive).toBe(false);
  expect(live.fullEnvelope).toBeNull();
  expect(live.envelopeSources.size).toBe(0);
  expect(live.planarMode).toBeNull();
});

it('known wrong result: #1927 — every planar draw read of envelope, mode and results goes through the frame screen', async () => {
  const { readFileSync } = await import('node:fs');
  const viewport = readFileSync(new URL('../../../components/Viewport.svelte', import.meta.url), 'utf8');
  const body = (from: string, to: string) => viewport.slice(viewport.indexOf(from), viewport.indexOf(to, viewport.indexOf(from)));
  expect(viewport).toContain('const frameScreen = () => resultsStore.screenFor(exportFrame !== null);');
  expect(viewport).not.toMatch(/resultsStore\.screen\.(?:envelopeActive|fullEnvelope|envelopeSources|planarMode)/);
  expect(body('const resNow', '\n')).not.toContain('resultsStore.screen');
  expect(body('function shownPlanarMode', '\n  }')).toContain('frameScreen()');
});
