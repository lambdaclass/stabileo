/**
 * The build timelapse puts up what is drawn over the shells with the shells under it: a stair's
 * steps with its flight, a plate's outline with its plate, and a plate not meshed yet as a piece of
 * its own. Nothing of the building stands before its turn.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { galleryExample } from '../../data/__tests__/gallery-examples';
import { physicalPlates, preparePlatesForAnalysis } from '../../store/physical-plates';
import { meshBeforeAnalysis } from '../../store/mesh-policy.svelte';
import { syncStairSteps } from '../stair-steps-sync';
import { createTimelapseView, type TimelapseRefs } from '../build-timelapse-view';
import { buildTimelapse, LEAD_S } from '../../store/build-timelapse.svelte';
import { asBuiltShown } from '../building-detail';

beforeAll(async () => { await initSolver(); });
let meshed: boolean;
let renderMode: typeof uiStore.renderMode3D;
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); meshed = meshBeforeAnalysis.value; renderMode = uiStore.renderMode3D; });
afterEach(() => {
  buildTimelapse.close();
  meshBeforeAnalysis.value = meshed;
  uiStore.renderMode3D = renderMode;
  uiStore.analysisMode = '3d';
});

const nodeAt = (id: number) => { const n = modelStore.nodes.get(id); return n ? { x: n.x, y: n.y, z: n.z ?? 0 } : null; };

/** The scene the viewport keeps, one empty group per member and shell, and the steps as the viewport draws them. */
function stage(): { refs: TimelapseRefs; outlines: Map<number, THREE.Group> } {
  const scene = new THREE.Scene();
  const elementsParent = new THREE.Group(), shellsParent = new THREE.Group(), supportsParent = new THREE.Group();
  scene.add(elementsParent, shellsParent, supportsParent);
  const group = (parent: THREE.Group) => { const g = new THREE.Group(); parent.add(g); return g; };
  const elementGroups = new Map([...modelStore.elements.keys()].map((id) => [id, group(elementsParent)] as const));
  const shellGroups = new Map<string, THREE.Group>();
  for (const id of modelStore.quads.keys()) shellGroups.set(`q${id}`, group(shellsParent));
  for (const id of modelStore.plates.keys()) shellGroups.set(`p${id}`, group(shellsParent));
  const outlines = new Map<number, THREE.Group>();
  for (const pl of physicalPlates()) {
    const meshedPlate = (pl.group.members.quads?.length ?? 0) + (pl.group.members.plates?.length ?? 0) > 0;
    const g = group(shellsParent);
    shellGroups.set(`${meshedPlate ? 'O' : 'P'}${pl.id}`, g);
    if (meshedPlate) outlines.set(pl.id, g);
  }
  syncStairSteps(shellsParent, 'sections', nodeAt);
  return {
    refs: { scene, elementGroups, shellGroups, supportGizmos: new Map(), shellsParent, keep: new Set([elementsParent, shellsParent, supportsParent]), background: new Set(), project2D: false },
    outlines,
  };
}

/** Each flight: whether its steps are drawn, and whether any shell of its own is. */
function flights(refs: TimelapseRefs): Array<{ id: number; steps: boolean; shells: boolean }> {
  return physicalPlates().filter((p) => p.physical.stair).map((p) => {
    const steps = refs.shellsParent.children.find((c) => c.userData.stairSteps === p.id)!;
    const keys = [...(p.group.members.quads ?? []).map((q) => `q${q}`), ...(p.group.members.plates ?? []).map((q) => `p${q}`)];
    const own = keys.length ? keys : [`P${p.id}`];
    return { id: p.id, steps: steps.visible, shells: own.some((k) => refs.shellGroups.get(k)!.visible) };
  });
}

function play(refs: TimelapseRefs) {
  const view = createTimelapseView();
  const camera = new THREE.PerspectiveCamera();
  const target = new THREE.Vector3();
  buildTimelapse.style = 'model';
  buildTimelapse.open();
  buildTimelapse.pause();
  const first = view.frame(refs, camera, target, 0)!;
  const at = (share: number) => {
    buildTimelapse.seek(LEAD_S + share * (buildTimelapse.total - LEAD_S));
    return view.frame(refs, camera, target, 0)!;
  };
  return { view, first, at };
}

describe('the build timelapse of a building with a stair', () => {
  it('puts up each flight\'s steps with the flight, the plates not meshed yet in their turn, and gives everything back', async () => {
    await galleryExample('pro-rc-party-wall').load();
    const plates = physicalPlates();
    expect(plates.filter((p) => p.physical.stair)).toHaveLength(12);
    expect(plates.every((p) => !(p.group.members.quads?.length))).toBe(true);
    const { refs } = stage();
    const orphan = new THREE.Group();
    orphan.userData.stairSteps = -1;
    refs.shellsParent.add(orphan);
    uiStore.renderMode3D = 'sections';
    const { view, first, at } = play(refs);
    expect(asBuiltShown(), 'the building is not drawn as built under the build').toBe(false);
    expect(first.pieces, 'every member and every plate is a piece').toBe(modelStore.elements.size + plates.length);

    for (const share of [0.05, 0.3, 0.6, 0.9]) {
      at(share);
      for (const f of flights(refs)) expect(f.steps, `flight ${f.id} at ${share}`).toBe(f.shells);
      expect(orphan.visible, 'steps of a plate no stage puts up stand throughout').toBe(true);
    }
    at(0.3);
    const standing = [...refs.shellGroups].filter(([k]) => k[0] === 'P').map(([, g]) => g.visible);
    expect(standing.some(Boolean)).toBe(true);
    expect(standing.every(Boolean), 'the upper plates are not standing yet').toBe(false);
    expect(flights(refs).every((f) => f.steps), 'the upper flights are not standing yet').toBe(false);

    at(1);
    expect(flights(refs).every((f) => f.steps && f.shells)).toBe(true);
    expect([...refs.shellGroups.values()].every((g) => g.visible)).toBe(true);

    at(0.05);
    view.restore(refs.scene);
    buildTimelapse.close();
    expect(asBuiltShown()).toBe(true);
    expect(refs.shellsParent.children.every((c) => c.visible && c.matrixAutoUpdate)).toBe(true);
  }, 120_000);

  it('once meshed, puts up the steps and the outline of each plate with its shells', async () => {
    await galleryExample('pro-rc-party-wall').load();
    meshBeforeAnalysis.value = true;
    expect(preparePlatesForAnalysis().ok).toBe(true);
    const { refs, outlines } = stage();
    expect(outlines.size).toBeGreaterThan(0);
    const { first, at } = play(refs);
    expect(first.pieces, 'the meshed plates are their shells').toBe(modelStore.elements.size + modelStore.quads.size + modelStore.plates.size);

    for (const share of [0.05, 0.3, 0.6, 0.9]) {
      at(share);
      for (const f of flights(refs)) expect(f.steps, `flight ${f.id} at ${share}`).toBe(f.shells);
      for (const pl of physicalPlates()) {
        const o = outlines.get(pl.id);
        if (!o) continue;
        const keys = [...(pl.group.members.quads ?? []).map((q) => `q${q}`), ...(pl.group.members.plates ?? []).map((q) => `p${q}`)];
        expect(o.visible, `outline of ${pl.id} at ${share}`).toBe(keys.some((k) => refs.shellGroups.get(k)!.visible));
      }
    }
  }, 120_000);
});
