import { expect, it, vi } from 'vitest';
import { Sprite, type Mesh, type SphereGeometry } from 'three';
import type { ElementForces3D } from '../../engine/types-3d';
import { modelStore } from '../../store/model.svelte';
import { createDiagramGroup3D, createEnvelopeDiagramGroup3D } from '../diagram-render-3d';
import { disposeObject } from '../selection-helpers';

vi.mock('../selection-helpers', async (real) => ({ ...(await real<typeof import('../selection-helpers')>()), createTextSprite: () => new Sprite() }));

const force = (elementId: number): ElementForces3D => ({
  elementId, length: 5, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0,
  vzStart: 0, vzEnd: 0, myStart: -10, myEnd: 25, mzStart: 0, mzEnd: 0, mxStart: 0, mxEnd: 0,
  releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false,
  releaseTStart: false, releaseTEnd: false,
  qYI: 0, qYJ: 0, qZI: 0, qZJ: 0, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
});

const markers = (showValues: boolean) => {
  modelStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(5, 0, 0);
  const group = createDiagramGroup3D(modelStore.elements, modelStore.nodes, [force(modelStore.addElement(a, b))], 'momentY', 1, showValues);
  try {
    return {
      spheres: group.children.filter((c) => (c as Mesh).isMesh && ((c as Mesh).geometry as SphereGeometry).type === 'SphereGeometry').length,
      labels: group.children.filter((c) => (c as Sprite).isSprite).length,
    };
  } finally { disposeObject(group); modelStore.clear(); }
};

it('labels each member’s peaks only when their values are shown, and draws no sphere at them', () => {
  expect(markers(false)).toEqual({ spheres: 0, labels: 0 });
  const shown = markers(true);
  expect(shown.spheres).toBe(0);
  expect(shown.labels).toBeGreaterThan(0);
});

it('labels an envelope’s extremes only when its values are shown, and draws no sphere at them', () => {
  modelStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(5, 0, 0);
  const id = modelStore.addElement(a, b);
  const envelope = { kind: 'momentY' as const, globalMax: 10, elements: [{ elementId: id, tPositions: [0, 0.5, 1], posValues: [4, 10, 4], negValues: [-3, -8, -3] }] };
  const hidden = createEnvelopeDiagramGroup3D(modelStore.elements, modelStore.nodes, envelope, 'momentY', 1, false);
  try {
    expect(hidden.children.filter((c) => (c as Sprite).isSprite)).toHaveLength(0);
  } finally { disposeObject(hidden); }
  const group = createEnvelopeDiagramGroup3D(modelStore.elements, modelStore.nodes, envelope, 'momentY', 1, true);
  try {
    expect(group.children.filter((c) => (c as Mesh).isMesh && ((c as Mesh).geometry as SphereGeometry).type === 'SphereGeometry')).toHaveLength(0);
    expect(group.children.filter((c) => (c as Sprite).isSprite).length).toBeGreaterThan(0);
  } finally { disposeObject(group); modelStore.clear(); }
});
