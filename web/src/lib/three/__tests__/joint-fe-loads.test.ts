/**
 * The loads of a joint drawn at the members' cut ends: an axial force points away from the member
 * when it pulls and into it when it pushes, labelled with the value as typed, whichever end of
 * the member meets the joint.
 */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildJointLoads, declutterLabels, stubLoad } from '../joint-fe-loads';

const labels: string[] = [];
vi.mock('../selection-helpers', async (original) => ({
  ...(await original<typeof import('../selection-helpers')>()),
  createTextSpriteCached: (text: string) => { labels.push(text); const s = new THREE.Sprite(); s.name = text; return s; },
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

  it('lays every component of a member out at its own place, beyond the cut, and leaves out the ones too small to matter', () => {
    const { geometry: g, members } = geometry('start');
    const group = buildJointLoads(g, { members: members as never }, new Map([['m1', [30, 5, -4, 2, 6, -3]]]), 1);
    const sprites = group.children.filter((c) => c instanceof THREE.Sprite);
    expect(sprites.map((s) => s.name.split(' ')[0]).sort()).toEqual(['Mx', 'My', 'Mz', 'N', 'Vy', 'Vz']);
    for (const [k, a] of sprites.entries()) for (const b of sprites.slice(k + 1)) expect(a.position.distanceTo(b.position), `${a.name} / ${b.name}`).toBeGreaterThan(0.03);
    const tails = group.children.filter((c) => c instanceof THREE.ArrowHelper).map((c) => c.position);
    expect(tails.every((t) => t.x > 0.5)).toBe(true);
    const crowded = buildJointLoads(g, { members: members as never }, new Map([['m1', [30, 0.1, -0.004, 0.001, 6, 0.02]]]), 1);
    expect(crowded.children.filter((c) => c instanceof THREE.Sprite).map((s) => s.name.split(' ')[0]).sort()).toEqual(['My', 'N']);
  });

  it('moves values that would cover each other apart on the screen, the largest staying where it belongs', () => {
    const { geometry: g, members } = geometry('start');
    const group = buildJointLoads(g, { members: members as never }, new Map([['m1', [30, 5, -4, 2, 6, -3]]]), 1);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);
    camera.position.set(40, 0, 0);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    declutterLabels(group, camera, 800, 800);
    const sprites = group.children.filter((c): c is THREE.Sprite => c instanceof THREE.Sprite);
    const onScreen = sprites.map((s) => { const p = s.position.clone().project(camera); return [p.x * 400, p.y * 400] as const; });
    const tall = 0.026 * 0.6 * 800;
    for (let i = 0; i < onScreen.length; i++) for (let j = i + 1; j < onScreen.length; j++) {
      const [a, b] = [onScreen[i]!, onScreen[j]!];
      const wide = (s: THREE.Sprite) => 0.62 * tall * s.name.length + 6;
      const apart = Math.abs(a[0] - b[0]) >= (wide(sprites[i]!) + wide(sprites[j]!)) / 2 - 1e-6 || Math.abs(a[1] - b[1]) >= tall - 1e-6;
      expect(apart, `${sprites[i]!.name} / ${sprites[j]!.name}`).toBe(true);
    }
    const largest = sprites.find((s) => s.name.startsWith('N '))!;
    expect(largest.position.distanceTo(largest.userData.anchor as THREE.Vector3)).toBeLessThan(1e-6);
  });
});
