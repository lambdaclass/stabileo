import { toneObject } from '../category-tone';
import { beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { modelStore, resultsStore, uiStore } from '../../store';
import { ElementsBatched } from '../../three/elements-batched';
import { createElementGroup } from '../../three/create-element-mesh';
import { createQuadMesh } from '../../three/create-shell-mesh';
import { dropDeformed, syncDeformed, type ResultsSyncContext } from '../results-sync';
import type { AnalysisResults3D } from '../../engine/types-3d';

const result = (uz: number) => ({
  displacements: [...modelStore.nodes.keys()].map((nodeId) => ({ nodeId, ux: 0, uy: 0, uz, rx: 0, ry: 0, rz: 0 })), reactions: [], elementForces: [],
}) as unknown as AnalysisResults3D;

function scene(): ResultsSyncContext {
  modelStore.clear();
  const n = [[0, 0], [4, 0], [4, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 3));
  const e = modelStore.addElement(n[0]!, n[1]!, 'frame');
  const q = modelStore.addQuad([n[0]!, n[1]!, n[2]!, n[3]!], 1, 0.2);
  const at = (id: number) => { const p = modelStore.nodes.get(id)!; return { x: p.x, y: p.y, z: p.z ?? 0 }; };
  const section = modelStore.sections.get(modelStore.elements.get(e)!.sectionId);
  return {
    initialized: true, resultsParent: new THREE.Group(), scene: new THREE.Scene(),
    elementGroups: new Map([[e, createElementGroup(at(n[0]!), at(n[1]!), { elementId: e, elementType: 'frame', section, renderMode: 'sections' })]]),
    shellGroups: new Map([[`q${q}`, createQuadMesh(at(n[0]!), at(n[1]!), at(n[2]!), at(n[3]!), q, { renderMode: 'sections', thickness: 0.2 })]]),
    elementsBatched: new ElementsBatched(),
    deformedGroup: null, diagramGroup: null, overlayDiagramGroup: null, reactionGroup: null, constraintForcesGroup: null, nodeLabelsGroup: null,
    elementLabelsGroup: null, lengthLabelsGroup: null, shellLabelsGroup: null, verificationLabelsGroup: null,
    lastDeformedAnimScale: null, lastDespieceSep: null, colorMapApplied: false,
  };
}
const show = (uz: number) => { resultsStore.setResults3D(result(uz)); resultsStore.diagramType = 'deformed'; };
const orange = (ctx: ResultsSyncContext) => (ctx.deformedGroup!.children.find((c) => c instanceof THREE.LineSegments) as THREE.LineSegments).geometry.getAttribute('position').count;
const visible = (ctx: ResultsSyncContext) => [...ctx.elementGroups.values(), ...ctx.shellGroups.values()].map((g) => g.visible);

describe('the deformed shape in the sections view', () => {
  beforeEach(() => { uiStore.analysisMode = 'pro'; uiStore.renderMode3D = 'sections'; });

  it('is the volumes themselves, in place of the ones at rest and with no line over them', () => {
    const ctx = scene();
    show(-0.01);
    syncDeformed(ctx);
    expect(ctx.deformedSolids!.group.children).toHaveLength(2);
    expect(orange(ctx)).toBe(0);
    expect(visible(ctx)).toEqual([false, false]);
    expect(ctx.elementsBatched.mesh.visible).toBe(true);
  });

  it('follows the scale without building anything again', () => {
    const ctx = scene();
    show(-0.01);
    syncDeformed(ctx, 10);
    const [group, solids] = [ctx.deformedGroup, ctx.deformedSolids];
    syncDeformed(ctx, 25);
    expect(ctx.deformedGroup).toBe(group);
    expect(ctx.deformedSolids).toBe(solids);
    expect(solids!.scale.value).toBe(25);
  });

  it('moves the same volumes when the results change', () => {
    const ctx = scene();
    show(-0.01);
    syncDeformed(ctx);
    const solids = ctx.deformedSolids;
    show(-0.02);
    syncDeformed(ctx);
    expect(ctx.deformedSolids).toBe(solids);
    let moved = NaN;
    solids!.group.traverse((o) => { const a = (o as THREE.Mesh).geometry?.getAttribute('aDisp'); if (a) moved = a.getZ(0); });
    expect(moved).toBeCloseTo(-0.02, 7);
  });

  it('gives the structure at rest back when the view changes', () => {
    const ctx = scene();
    show(-0.01);
    syncDeformed(ctx);
    resultsStore.diagramType = 'none';
    syncDeformed(ctx);
    expect(ctx.deformedGroup).toBeNull();
    expect(ctx.resultsParent.children).toHaveLength(0);
    expect(visible(ctx)).toEqual([true, true]);
    expect(ctx.elementsBatched.mesh.visible).toBe(false);
    dropDeformed(ctx);
  });

  it('leaves the members hidden when the free bodies take their place', () => {
    const ctx = scene();
    show(-0.01);
    syncDeformed(ctx);
    resultsStore.diagramType = 'despiece';
    syncDeformed(ctx);
    expect(ctx.deformedGroup).toBeNull();
    expect([...ctx.elementGroups.values()].map((g) => g.visible)).toEqual([false]);
  });

  it('in the line view keeps the members\' lines and adds the slabs\' surfaces, which follow the scale too', () => {
    const ctx = scene();
    uiStore.renderMode3D = 'wireframe';
    show(-0.01);
    syncDeformed(ctx, 10);
    expect(orange(ctx)).toBeGreaterThan(0);
    expect(ctx.deformedSolids!.group.children).toHaveLength(1);
    expect(visible(ctx)).toEqual([true, true]);
    syncDeformed(ctx, 40);
    expect(ctx.deformedSolids!.scale.value).toBe(40);
  });

  it('in the line view keeps a selected slab in full, and a halftone put on meanwhile leaves nothing faint', () => {
    const ctx = scene();
    uiStore.renderMode3D = 'wireframe';
    const [key, group] = [...ctx.shellGroups][0]!;
    const looks = () => group.children.map((c) => { const m = (c as THREE.Mesh).material as THREE.Material; return [m.transparent, m.opacity]; });
    const before = looks();
    show(-0.01);
    syncDeformed(ctx);
    expect(looks()).not.toEqual(before);
    uiStore.selectShell(key);
    ctx.deformedSolids!.hideRest();
    expect(looks()).toEqual(before);
    uiStore.clearSelection();
    ctx.deformedSolids!.hideRest();
    expect(looks()).not.toEqual(before);
    toneObject(group, 'halftone');
    resultsStore.diagramType = 'none';
    syncDeformed(ctx);
    toneObject(group, 'visible');
    expect(looks()).toEqual(before);
  });

  it('in the line view draws the structure at rest faint and without its offset guides, and brings all of it back', () => {
    const ctx = scene(), guide = new THREE.Group();
    ctx.offsetGuides = () => [guide, null];
    uiStore.renderMode3D = 'wireframe';
    const look = () => [...ctx.shellGroups.values()].flatMap((g) => g.children.map((c) => { const m = (c as THREE.Mesh).material as THREE.Material; return [m.transparent, m.opacity]; }));
    const line = () => { const m = ctx.elementsBatched.mesh.material; return [m.transparent, m.opacity, m.linewidth]; };
    const before = { look: look(), line: line() };
    show(-0.01);
    syncDeformed(ctx);
    expect(guide.visible).toBe(false);
    look().forEach(([, opacity], i) => expect(opacity).toBeLessThan(before.look[i]![1] as number));
    expect(line()[1]).toBeLessThan(1);
    expect(line()[2]).toBeLessThan(before.line[2] as number);
    resultsStore.diagramType = 'none';
    syncDeformed(ctx);
    expect({ look: look(), line: line() }).toEqual(before);
    expect(guide.visible).toBe(true);
  });
});
