/** In the sections view the deformed shape of a stair is the stair: its steps go with the flight's shells and none is left behind at rest. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { modelStore, resultsStore, uiStore } from '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { galleryExample } from '../../data/__tests__/gallery-examples';
import { physicalPlates, preparePlatesForAnalysis } from '../../store/physical-plates';
import { meshBeforeAnalysis } from '../../store/mesh-policy.svelte';
import { createQuadMesh } from '../../three/create-shell-mesh';
import { ElementsBatched } from '../../three/elements-batched';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { syncDeformed, type ResultsSyncContext } from '../results-sync';
import { drawnStairSteps, syncStairSteps } from '../stair-steps-sync';

beforeAll(async () => { await initSolver(); });
afterEach(() => { uiStore.analysisMode = '3d'; modelStore.clear(); });

const nodeAt = (id: number) => { const n = modelStore.nodes.get(id); return n ? { x: n.x, y: n.y, z: n.z ?? 0 } : null; };

describe('a stair of plates drawn deformed', () => {
  it('moves its steps with its flight, and shows the ones at rest again on leaving', async () => {
    await galleryExample('pro-rc-party-wall').load();
    uiStore.analysisMode = 'pro';
    uiStore.renderMode3D = 'sections';
    meshBeforeAnalysis.value = true;
    expect(preparePlatesForAnalysis().ok).toBe(true);
    const flight = physicalPlates().find((p) => p.physical.stair?.steps)!, quads = flight.group.members.quads!;
    expect(quads.length).toBeGreaterThan(0);
    const parent = new THREE.Group(), shellGroups = new Map<string, THREE.Group>();
    for (const q of quads) {
      const c = modelStore.quads.get(q)!.nodes.map((n) => nodeAt(n)!);
      const g = createQuadMesh(c[0]!, c[1]!, c[2]!, c[3]!, q, { renderMode: 'sections', thickness: flight.surface.thickness });
      shellGroups.set(`q${q}`, g);
      parent.add(g);
    }
    syncStairSteps(parent, 'sections', nodeAt);
    const steps = drawnStairSteps(parent);
    expect(steps.size).toBe(12);
    const own = steps.get(flight.id)!, at = (own.children[0] as THREE.Mesh).geometry.getAttribute('position').count;
    expect(own.userData.on).toEqual(quads.map((q) => `q${q}`));

    const ctx = {
      initialized: true, resultsParent: new THREE.Group(), scene: new THREE.Scene(), elementGroups: new Map(), shellGroups, elementsBatched: new ElementsBatched(),
      deformedGroup: null, diagramGroup: null, overlayDiagramGroup: null, reactionGroup: null, constraintForcesGroup: null, nodeLabelsGroup: null,
      elementLabelsGroup: null, lengthLabelsGroup: null, shellLabelsGroup: null, verificationLabelsGroup: null, lastDeformedAnimScale: null, lastDespieceSep: null, colorMapApplied: false,
    } as unknown as ResultsSyncContext;
    resultsStore.setResults3D({
      displacements: [...modelStore.nodes.keys()].map((nodeId) => ({ nodeId, ux: 0.001, uy: 0, uz: -0.002, rx: 0, ry: 0, rz: 0 })), reactions: [], elementForces: [],
    } as unknown as AnalysisResults3D);
    resultsStore.diagramType = 'deformed';
    syncDeformed(ctx, 100);
    expect([...steps.values()].every((g) => !g.visible)).toBe(true);
    let mesh!: THREE.Mesh;
    ctx.deformedSolids!.group.traverse((o) => { if (!mesh && o instanceof THREE.Mesh && o.geometry.getAttribute('aDisp')) mesh = o; });
    const disp = mesh.geometry.getAttribute('aDisp');
    expect(disp.count).toBeGreaterThan(at);
    for (let i = 0; i < disp.count; i++) {
      expect(disp.getX(i)).toBeCloseTo(0.001, 8);
      expect(disp.getZ(i)).toBeCloseTo(-0.002, 8);
    }
    const top = Math.max(...(own.children[0] as THREE.Mesh).geometry.getAttribute('position').array.filter((_, i) => i % 3 === 2));
    const p = mesh.geometry.getAttribute('position');
    expect(Math.max(...Array.from({ length: p.count }, (_, i) => p.getZ(i)))).toBeCloseTo(top, 4);

    resultsStore.diagramType = 'none';
    syncDeformed(ctx);
    expect([...steps.values()].every((g) => g.visible)).toBe(true);
  }, 120_000);
});
