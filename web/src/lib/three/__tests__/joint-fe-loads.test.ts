/**
 * The loads of a joint drawn at the members' cut ends: an axial force points away from the member
 * when it pulls and into it when it pushes, labelled with the value as typed, whichever end of
 * the member meets the joint.
 */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildJointLoads, stubLoad } from '../joint-fe-loads';

const labels: string[] = [];
vi.mock('../selection-helpers', async (original) => ({
  ...(await original<typeof import('../selection-helpers')>()),
  createTextSpriteCached: (text: string) => { labels.push(text); return new THREE.Sprite(); },
}));
import type { FeJointGeometry } from '../../connection/fe/types';

const X: [number, number, number] = [1, 0, 0], Y: [number, number, number] = [0, 1, 0], Z: [number, number, number] = [0, 0, 1];
const geometry = (end: 'start' | 'end'): { geometry: FeJointGeometry; members: { id: string; end: 'start' | 'end'; node: [number, number, number]; axes: [typeof X, typeof Y, typeof Z] }[] } => ({
  geometry: { plates: [], bolts: [], welds: [], ends: [{ member: 'm1', point: end === 'start' ? [0.5, 0, 0] : [-0.5, 0, 0], axes: end === 'start' ? [X, Y, Z] : [[-1, 0, 0], [0, -1, 0], Z], supported: false }] },
  members: [{ id: 'm1', end, node: [0, 0, 0], axes: [X, Y, Z] }],
});

function axial(end: 'start' | 'end', n: number) {
  const { geometry: g, members } = geometry(end);
  const group = buildJointLoads(g, { members: members as never }, new Map([['m1', [n, 0, 0, 0, 0, 0]]]), 1);
  const arrow = group.children.find((c) => c instanceof THREE.ArrowHelper) as THREE.ArrowHelper;
  const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(arrow.quaternion);
  return { dir, tail: arrow.position.clone(), text: labels.at(-1) };
}

describe('the loads drawn on a joint', () => {
  it('points an axial force away from the member when it pulls and into it when it pushes, at either end', () => {
    expect(axial('start', 30).dir.x).toBeGreaterThan(0.99);
    expect(axial('start', -20).dir.x).toBeLessThan(-0.99);
    expect(axial('end', 30).dir.x).toBeLessThan(-0.99);
    expect(axial('end', -20).dir.x).toBeGreaterThan(0.99);
    const pushed = axial('start', -20);
    expect(pushed.tail.x).toBeGreaterThan(0.5);
    const pulled = axial('end', 30);
    expect(pulled.tail.x).toBeLessThan(-0.5);
    expect(pulled.tail.x + pulled.dir.x * 0.3).toBeLessThan(-0.5);
    expect(pushed.text).toBe('N -20.0 kN');
    expect(axial('end', 30).text).toBe('N 30.0 kN');
  });

  it('puts on the stub end the force and moment the engine applies there', () => {
    expect(stubLoad([10, 2, 3, 0, 4, 5], 'start', 0.2)).toEqual({ force: [10, -2, -3], moment: [-0, -4 - 0.2 * 3, -5 + 0.2 * 2] });
    expect(stubLoad([10, 2, 3, 0, 4, 5], 'end', 0.2)).toEqual({ force: [-10, 2, 3], moment: [0, 4 - 0.2 * 3, 5 + 0.2 * 2] });
  });
});
