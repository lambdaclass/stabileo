import { afterEach, describe, expect, it } from 'vitest';
import type { Group, Mesh } from 'three';
import type { Diagram3DKind } from '../../engine/diagrams-3d';
import type { ElementForces3D, EnvelopeDiagramData3D } from '../../engine/types-3d';
import { modelStore } from '../../store/model.svelte';
import { createDiagramGroup3D, createEnvelopeDiagramGroup3D } from '../diagram-render-3d';
import { disposeObject } from '../selection-helpers';

const KINDS: Diagram3DKind[] = ['axial', 'shearY', 'shearZ', 'momentY', 'momentZ', 'torsion'];
const MEMBERS: [number, number, number][] = [[5, 0, 0], [-5, 0, 0], [0, 5, 0], [0, -5, 0], [0, 0, 5], [0, 0, -5], [3, 4, 0], [3, 2, 1], [1, 1, 4], [-2, 3, -4]];

afterEach(() => modelStore.clear());

function member(j: [number, number, number], roll: number) {
  modelStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(...j);
  const id = modelStore.addElement(a, b);
  if (roll) modelStore.elements.get(id)!.rollAngle = roll;
  return id;
}

const forces = (elementId: number, length: number): ElementForces3D => ({
  elementId, length, nStart: 4, nEnd: 9, vyStart: 3, vyEnd: -6, vzStart: -5, vzEnd: 2, myStart: 10, myEnd: -4, mzStart: -7, mzEnd: 8, mxStart: 2, mxEnd: 6,
  releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
  qYI: 1, qYJ: 2, qZI: -3, qZJ: -1, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
});

function points(group: Group): number[][] {
  const out: number[][] = [];
  group.traverse((o) => {
    const p = (o as Mesh).geometry?.getAttribute?.('position');
    if (p && o.userData.type?.endsWith('Mesh')) for (let i = 0; i < p.count; i++) out.push([p.getX(i), p.getY(i), p.getZ(i)]);
  });
  disposeObject(group);
  return out;
}

/** Each vertex and its mirror image have the member's axis halfway between them. */
function expectMirrored(usual: number[][], inverted: number[][], axis: [number, number, number]) {
  expect(usual.length).toBeGreaterThan(0);
  expect(inverted.length).toBe(usual.length);
  const L2 = axis.reduce((s, c) => s + c * c, 0);
  let farthest = 0;
  usual.forEach((p, i) => {
    const q = inverted[i]!, mid = p.map((c, k) => (c + q[k]!) / 2), t = mid.reduce((s, c, k) => s + c * axis[k]!, 0) / L2;
    mid.forEach((c, k) => expect(c).toBeCloseTo(t * axis[k]!, 4));
    farthest = Math.max(farthest, Math.hypot(...p.map((c, k) => c - q[k]!)));
  });
  expect(farthest).toBeGreaterThan(0.1);
}

describe.each([false, true])('a 3D diagram inverted on its own (toward local axes: %s)', (toward) => {
  it.each(KINDS)('%s stands on the other side of a member in any direction', (kind) => {
    for (const j of MEMBERS) for (const roll of [0, 35]) for (const left of [false, true]) {
      const id = member(j, roll), ef = [forces(id, Math.hypot(...j))];
      const draw = (inverted: boolean) => points(createDiagramGroup3D(modelStore.elements, modelStore.nodes, ef, kind, 1, false, left, modelStore.sections, toward, 'SI', inverted));
      expectMirrored(draw(false), draw(true), j);
    }
  });

  it.each(KINDS)('%s mirrors both curves of its envelope', (kind) => {
    for (const j of MEMBERS) {
      const id = member(j, 0);
      const data: EnvelopeDiagramData3D = { kind, globalMax: 20, elements: [{ elementId: id, tPositions: [0, 0.5, 1], posValues: [2, 20, 3], negValues: [-1, -10, -6] }] } as EnvelopeDiagramData3D;
      const draw = (inverted: boolean) => points(createEnvelopeDiagramGroup3D(modelStore.elements, modelStore.nodes, data, kind, 1, false, false, modelStore.sections, toward, 'SI', inverted));
      expectMirrored(draw(false), draw(true), j);
    }
  });
});
