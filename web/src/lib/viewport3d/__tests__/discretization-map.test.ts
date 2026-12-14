/**
 * The discretization-error map takes over the shells: one that has no indicator (alone in its
 * recovery patches, or not a web element) must not keep a stress contour from before — on the
 * error map's scale it reads as an error value — nor the deformed shape the contour sat on.
 * Against the real engine and the real discretization store.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { modelStore, resultsStore, uiStore } from '../../store';
import { discretizationStore } from '../../store/discretization.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { ElementsBatched } from '../../three/elements-batched';
import { createQuadMesh } from '../../three/create-shell-mesh';
import { applyShellNodalColors, displaceShellFace } from '../../three/stress-heatmap';
import { syncColorMap3D, type ResultsSyncContext } from '../results-sync';
import { backgroundChecks } from '../../store/background-checks';

backgroundChecks.set(true);

beforeAll(async () => { await initSolver(); });

function context(shellGroups: Map<string, THREE.Group>): ResultsSyncContext {
  return {
    initialized: true,
    resultsParent: new THREE.Group(),
    scene: new THREE.Scene(),
    elementGroups: new Map(),
    elementsBatched: new ElementsBatched(),
    shellGroups,
    deformedGroup: null, diagramGroup: null, overlayDiagramGroup: null,
    reactionGroup: null, constraintForcesGroup: null, nodeLabelsGroup: null,
    elementLabelsGroup: null, lengthLabelsGroup: null, shellLabelsGroup: null, verificationLabelsGroup: null,
    lastDeformedAnimScale: null, lastDespieceSep: null,
    colorMapApplied: false,
  };
}

const face = (g: THREE.Group) => g.children.find((c) => c instanceof THREE.Mesh && c.userData.shellFace) as THREE.Mesh;
const square = (id: number) => createQuadMesh({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 1, y: 1, z: 0 }, { x: 0, y: 1, z: 0 }, id, { renderMode: 'solid', thickness: 0.1 });

it('known wrong result: #1927 — only a submitted shell contour counts as a painted result', async () => {
  const { renderedShellContour } = await import('../results-sync');
  const mesh = face(square(1));
  const item = { object: mesh, material: mesh.material as THREE.MeshStandardMaterial, geometry: mesh.geometry };
  applyShellNodalColors(mesh, [1, 2, 3, 4], { min: 0, max: 4 }, true);
  expect(renderedShellContour({ opaque: [], transparent: [], transmissive: [] })).toBe(false);
  expect(renderedShellContour({ opaque: [], transparent: [item], transmissive: [] })).toBe(true);
  item.material.opacity = 0;
  expect(renderedShellContour({ opaque: [item], transparent: [], transmissive: [] })).toBe(false);
  item.material.opacity = 1;
  mesh.geometry.deleteAttribute('color');
  expect(renderedShellContour({ opaque: [item], transparent: [], transmissive: [] })).toBe(false);
});

it('known wrong result: #1927 — a shell contour drawn through the shells’ batch counts as painted, and not once its shells are hidden', async () => {
  const { renderedShellContour } = await import('../results-sync');
  const { ShellBatch } = await import('../../three/shell-batch');
  const parent = new THREE.Group();
  const shell = square(1);
  parent.add(shell);
  applyShellNodalColors(face(shell), [1, 2, 3, 4], { min: 0, max: 4 }, true);
  const batch = new ShellBatch(parent);
  const drawn = () => {
    batch.sync();
    const items = batch.batches().filter((b): b is THREE.Mesh => b instanceof THREE.Mesh)
      .map((b) => ({ object: b, material: b.material as THREE.MeshStandardMaterial, geometry: b.geometry }));
    return renderedShellContour({ opaque: items, transparent: [], transmissive: [] });
  };
  expect(drawn()).toBe(true);
  face(shell).visible = false;
  expect(drawn()).toBe(false);
  face(shell).visible = true;
  expect(drawn()).toBe(true);
});

describe('the discretization-error map', () => {
  it('clears a previous contour, and its displacement, from shells it has no value for', async () => {
    uiStore.renderMode3D = 'solid';
    await modelStore.loadExample('rc-qa-diagnostic-shells');
    const r = modelStore.solve3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setResults3D(r);
    await vi.waitFor(() => expect(discretizationStore.estimate.status).toBe('done'), { timeout: 30_000, interval: 50 });
    const estimated = [...discretizationStore.elementMap().keys()][0]!;
    expect(estimated).toMatch(/^q\d+$/);

    // A shell with no indicator, still showing a stress contour on the deformed shape.
    const stale = square(99_999);
    const mesh = face(stale);
    const before = Float32Array.from(mesh.geometry.getAttribute('position').array as Float32Array);
    applyShellNodalColors(mesh, [1, 2, 3, 4], { min: 0, max: 4 }, true);
    displaceShellFace(mesh, [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]], 0.5, true);
    expect((mesh.material as THREE.MeshStandardMaterial).vertexColors).toBe(true);

    const ctx = context(new Map([[estimated, square(Number(estimated.slice(1)))], ['q99999', stale]]));
    discretizationStore.showMap = true;
    expect(discretizationStore.mapActive()).toBe(true);
    syncColorMap3D(ctx);

    expect((face(ctx.shellGroups.get(estimated)!).material as THREE.MeshStandardMaterial).vertexColors).toBe(true);
    const mat = mesh.material as THREE.MeshStandardMaterial;
    expect(mat.vertexColors).toBe(false);
    expect(mesh.geometry.hasAttribute('color')).toBe(false);
    expect(Array.from(mesh.geometry.getAttribute('position').array as Float32Array)).toEqual(Array.from(before));
    expect(mat.color.getHex()).toBe(stale.userData.baseFaceColor);
    discretizationStore.showMap = false;
  });
});

it('known wrong result: #1927 — a reaction cannot paint a missing or culled member diagram', async () => {
  const { renderedResultLayer } = await import('../results-sync');
  const diagram = new THREE.Group();
  const reactions = new THREE.Group();
  const member = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), new THREE.LineBasicMaterial());
  const arrow = member.clone();
  diagram.add(member);
  reactions.add(arrow);
  const item = (object: typeof member) => ({ object, material: object.material, geometry: object.geometry });
  const submitted = { opaque: [item(arrow)], transparent: [], transmissive: [] };
  expect(renderedResultLayer(submitted, reactions)).toBe(true);
  expect(renderedResultLayer(submitted, diagram)).toBe(false);
  submitted.opaque.push(item(member));
  expect(renderedResultLayer(submitted, diagram)).toBe(true);
});

it.each(['indexed', 'nonindexed'])('known wrong result: #1927 empty %s draw ranges cannot paint a result', async kind => {
  const { renderedShellContour, renderedResultLayer } = await import('../results-sync');
  const mesh = face(square(1));
  applyShellNodalColors(mesh, [1, 2, 3, 4], { min: 0, max: 4 }, true);
  const geometry = new THREE.BufferGeometry();
  const attribute = (count: number) => new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3);
  geometry.setAttribute('color', attribute(3));
  const item = { object: mesh, material: mesh.material as THREE.MeshStandardMaterial, geometry };
  const lists = { opaque: [item], transparent: [], transmissive: [] };
  for (const count of [0, 3]) {
    geometry.setAttribute('position', attribute(kind === 'indexed' ? 3 : count));
    if (kind === 'indexed') geometry.setIndex(count ? [0, 1, 2] : []);
    for (const start of [0, count]) {
      geometry.setDrawRange(start, Infinity);
      expect.soft(renderedResultLayer(lists, mesh)).toBe(start < count);
      expect.soft(renderedShellContour(lists)).toBe(start < count);
    }
  }
});
