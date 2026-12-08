/**
 * The forces a combination puts on a joint, drawn at the cut end of each member as the engine
 * applies them there: an axial force along the member, pointing away from it when it pulls and
 * into it when it pushes; shears across it; moments as double-headed arrows along their axis.
 * Colours and arrows as the rest of the app draws loads, sized to the joint. Every arrow lies
 * beyond the cut, never over the member. After an analysis, the support of the member the joint
 * bears on is drawn too, as a reaction: what it takes, which is what the forces leave out of balance.
 */
import * as THREE from 'three';
import { COLORS, LABEL_SCREEN, createTextSpriteCached } from './selection-helpers';
import type { FeJointGeometry, FeJointInput, Vec3 } from '../connection/fe/types';

type Forces = [number, number, number, number, number, number];

const v3 = (a: Vec3) => new THREE.Vector3(a[0], a[1], a[2]);

/** The force and moment on the cut end of a member's stub, in its axes, as `end_load` in the engine gives them. */
export function stubLoad(forces: Forces, end: 'start' | 'end', lever: number): { force: Vec3; moment: Vec3 } {
  const [n, vy, vz, mx, my, mz] = forces;
  return end === 'start'
    ? { force: [n, -vy, -vz], moment: [-mx, -my - lever * vz, -mz + lever * vy] }
    : { force: [-n, vy, vz], moment: [mx, my - lever * vz, mz + lever * vy] };
}

const fmt = (v: number, unit: string) => `${Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)} ${unit}`;

/** A value beside its arrow, the same size on screen at every zoom, as the model's load values are. */
function label(text: string, colour: number, at: THREE.Vector3): THREE.Sprite {
  const sprite = createTextSpriteCached(text, `#${new THREE.Color(colour).getHexString()}`, 28, true);
  sprite.scale.set(LABEL_SCREEN, LABEL_SCREEN, 1);
  sprite.position.copy(at);
  return sprite;
}

/**
 * The loads of one combination on the joint. `size` is the joint's size, which sets how long the
 * largest arrow is; arrows of smaller forces are shorter, down to a third of it.
 */
export function buildJointLoads(geometry: FeJointGeometry, input: { members: Pick<FeJointInput['members'][number], 'id' | 'end' | 'node' | 'axes'>[] }, forces: ReadonlyMap<string, Forces>, size: number, reaction: { member: string; force: Vec3 } | null = null): THREE.Group {
  const group = new THREE.Group();
  group.name = 'loads';
  const longest = 0.3 * size, head = 0.06 * size, width = 0.035 * size;
  const loads = geometry.ends.flatMap((e) => {
    const f = forces.get(e.member), member = input.members.find((m) => m.id === e.member);
    if (!f || !member) return [];
    const lever = v3(e.point).distanceTo(v3(member.node));
    return [{ e, ...stubLoad(f, member.end, lever) }];
  });
  const largest = Math.max(1e-9, ...loads.flatMap((l) => l.force.map(Math.abs)));
  const largestMoment = Math.max(1e-9, ...loads.flatMap((l) => l.moment.map(Math.abs)));
  for (const { e, force, moment } of loads) {
    const member = input.members.find((m) => m.id === e.member)!;
    const at = v3(e.point), axes = member.axes.map(v3) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const outward = member.end === 'end' ? axes[0].clone().negate() : axes[0].clone();
    for (const k of [0, 1, 2] as const) {
      const value = force[k];
      if (Math.abs(value) < 1e-6) continue;
      const dir = axes[k].clone().multiplyScalar(Math.sign(value));
      const length = longest * Math.max(1 / 3, Math.abs(value) / largest);
      const away = k === 0 ? dir.dot(outward) > 0 : false;
      const tail = away ? at.clone().addScaledVector(outward, 0.02 * size) : at.clone().addScaledVector(outward, 0.02 * size).addScaledVector(dir, -length);
      group.add(new THREE.ArrowHelper(dir, tail, length, COLORS.load, head, width));
      const name = ['N', 'Vy', 'Vz'][k]!, typed = (member.end === 'start') === (k === 0) ? value : -value;
      group.add(label(`${name} ${fmt(typed, 'kN')}`, COLORS.load, (away ? tail.clone().addScaledVector(dir, length) : tail).clone().addScaledVector(dir, away ? 0.04 * size : -0.04 * size)));
    }
    for (const k of [0, 1, 2] as const) {
      const value = moment[k];
      if (Math.abs(value) < 1e-6) continue;
      const dir = axes[k].clone().multiplyScalar(Math.sign(value));
      const length = 0.7 * longest * Math.max(1 / 3, Math.abs(value) / largestMoment);
      const inward = dir.dot(outward) < -0.5;
      const tail = at.clone().addScaledVector(outward, (inward ? length : 0) + 0.05 * size);
      group.add(new THREE.ArrowHelper(dir, tail, length, COLORS.moment, head, width));
      group.add(new THREE.ArrowHelper(dir, tail.clone().addScaledVector(dir, length - head), head, COLORS.moment, head, width));
      group.add(label(`${['Mx', 'My', 'Mz'][k]} ${fmt(value, 'kN·m')}`, COLORS.moment, tail.clone().addScaledVector(dir, length + 0.04 * size)));
    }
  }
  const support = reaction ? geometry.ends.find((e) => e.member === reaction.member) : undefined;
  const supported = support ? input.members.find((m) => m.id === support.member) : undefined;
  if (reaction && support && supported) {
    const at = v3(support.point), axis = v3(supported.axes[0]);
    const outward = supported.end === 'end' ? axis.negate() : axis;
    const r = v3(reaction.force), magnitude = r.length();
    if (magnitude > 1e-6) {
      const dir = r.clone().divideScalar(magnitude), length = longest;
      const away = dir.dot(outward) > 0;
      const tail = away ? at.clone().addScaledVector(outward, 0.02 * size) : at.clone().addScaledVector(outward, 0.02 * size).addScaledVector(dir, -length);
      group.add(new THREE.ArrowHelper(dir, tail, length, COLORS.reaction, head, width));
      group.add(label(`R ${fmt(magnitude, 'kN')}`, COLORS.reaction, (away ? tail.clone().addScaledVector(dir, length) : tail).clone().addScaledVector(dir, away ? 0.04 * size : -0.04 * size)));
    }
  }
  return group;
}

/** The size of a joint: the diagonal of the box its plates and ends stand in. */
export function jointSize(geometry: FeJointGeometry): number {
  const box = new THREE.Box3();
  for (const p of geometry.plates) for (const [x, y] of p.outline) box.expandByPoint(v3(p.origin).addScaledVector(v3(p.u), x).addScaledVector(v3(p.v), y));
  for (const e of geometry.ends) box.expandByPoint(v3(e.point));
  return box.isEmpty() ? 1 : box.getSize(new THREE.Vector3()).length();
}
