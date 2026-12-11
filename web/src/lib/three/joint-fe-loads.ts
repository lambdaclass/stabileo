/**
 * The forces a combination puts on a joint, drawn at the cut end of each member as the engine
 * applies them there: an axial force along the member, pointing away from it when it pulls and
 * into it when it pushes; shears across it; moments as double-headed arrows along their axis.
 * Colours and arrows as the rest of the app draws loads, sized to the joint. Every arrow lies
 * beyond the cut, never over the member, each at its own place along it. After an analysis, the support of the member the joint
 * bears on is drawn too, as a reaction: what it takes, which is what the forces leave out of balance.
 */
import * as THREE from 'three';
import { COLORS, LABEL_SCREEN, createTextSpriteCached, labelScaleUniform } from './selection-helpers';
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

/**
 * A value beside its arrow, the same size on screen at every zoom, as the model's load values are.
 * It keeps where it belongs and how much it says, for `declutterLabels` to move it from there.
 */
function label(text: string, colour: number, at: THREE.Vector3, weight: number): THREE.Sprite {
  const sprite = createTextSpriteCached(text, `#${new THREE.Color(colour).getHexString()}`, 28, true);
  sprite.scale.set(LABEL_SCREEN, LABEL_SCREEN, 1);
  sprite.position.copy(at);
  sprite.userData.anchor = at.clone();
  sprite.userData.chars = text.length;
  sprite.userData.weight = weight;
  return sprite;
}

/** Ways a label may stand off its place, in its own widths and heights; each label tries the nearest first. */
const OFFSETS: [number, number][] = [0, -1.1, 1.1, -2.2, 2.2, -3.3, 3.3].flatMap((dy) => [0, 1.05, -1.05].map((dx): [number, number] => [dx, dy]));

/**
 * Move the load values apart on the screen, as seen from `camera` in a view `width` by `height`
 * pixels: the largest first, each where it belongs or, when that overlaps a value already placed,
 * at the nearest place beside it that does not. A value with no room left stays where it belongs.
 */
export function declutterLabels(group: THREE.Object3D, camera: THREE.Camera, width: number, height: number): void {
  const tall = LABEL_SCREEN * 0.6 * labelScaleUniform.value * height;
  const labels = group.children.filter((c): c is THREE.Sprite => c instanceof THREE.Sprite && !!c.userData.anchor).sort((a, b) => (b.userData.weight ?? 0) - (a.userData.weight ?? 0));
  const placed: [number, number, number, number][] = [];
  const point = new THREE.Vector3();
  for (const sprite of labels) {
    point.copy(sprite.userData.anchor as THREE.Vector3).project(camera);
    const x = ((point.x + 1) / 2) * width, y = ((1 - point.y) / 2) * height;
    const wide = 0.62 * tall * (sprite.userData.chars ?? 8) + 6;
    const box = (dx: number, dy: number): [number, number, number, number] => [x + dx * wide - wide / 2, y + dy * tall - tall / 2, x + dx * wide + wide / 2, y + dy * tall + tall / 2];
    const free = (b: [number, number, number, number]) => placed.every((o) => b[2] <= o[0] || o[2] <= b[0] || b[3] <= o[1] || o[3] <= b[1]);
    const [dx, dy] = [...OFFSETS].sort((a, b) => Math.hypot(a[0] * wide, a[1] * tall) - Math.hypot(b[0] * wide, b[1] * tall)).find(([a, b]) => free(box(a, b))) ?? [0, 0];
    placed.push(box(dx, dy));
    point.set(((x + dx * wide) / width) * 2 - 1, 1 - ((y + dy * tall) / height) * 2, point.z).unproject(camera);
    sprite.position.copy(point);
  }
}

/** A component smaller than this share of the joint's largest is not drawn: it would only crowd the ones that matter. */
const NEGLIGIBLE = 0.01;

/**
 * The loads of one combination on the joint. `size` is the joint's size, which sets how long the
 * largest arrow is; arrows of smaller forces are shorter, down to a third of it. Each member's end
 * lays its arrows out along the member, beyond the cut, so no two start at one point: the shears
 * come into the member's axis just past the cut, the axial force runs along it with the twisting
 * moment beyond, and the bending moments stand further out. Each value is written at the free end
 * of its arrow; a component too small to matter, or written as zero, is left out.
 */
export function buildJointLoads(geometry: FeJointGeometry, input: { members: Pick<FeJointInput['members'][number], 'id' | 'end' | 'node' | 'axes'>[] }, forces: ReadonlyMap<string, Forces>, size: number, reaction: { member: string; force: Vec3 } | null = null): THREE.Group {
  const group = new THREE.Group();
  group.name = 'loads';
  const longest = 0.3 * size, head = 0.06 * size, width = 0.035 * size, gap = 0.02 * size, aside = 0.04 * size;
  const loads = geometry.ends.flatMap((e) => {
    const f = forces.get(e.member), member = input.members.find((m) => m.id === e.member);
    if (!f || !member) return [];
    const lever = v3(e.point).distanceTo(v3(member.node));
    return [{ e, ...stubLoad(f, member.end, lever) }];
  });
  const largest = Math.max(1e-9, ...loads.flatMap((l) => l.force.map(Math.abs)));
  const largestMoment = Math.max(1e-9, ...loads.flatMap((l) => l.moment.map(Math.abs)));
  const forceFloor = Math.max(0.005, NEGLIGIBLE * Math.max(largest, largestMoment / size));
  const momentFloor = Math.max(0.005, NEGLIGIBLE * Math.max(largestMoment, largest * size));
  const double = (dir: THREE.Vector3, tail: THREE.Vector3, length: number) => {
    group.add(new THREE.ArrowHelper(dir, tail, length, COLORS.moment, head, width));
    group.add(new THREE.ArrowHelper(dir, tail.clone().addScaledVector(dir, length - head), head, COLORS.moment, head, width));
  };
  for (const { e, force, moment } of loads) {
    const member = input.members.find((m) => m.id === e.member)!;
    const at = v3(e.point), axes = member.axes.map(v3) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const outward = member.end === 'end' ? axes[0].clone().negate() : axes[0].clone();
    const along = (k: number) => at.clone().addScaledVector(outward, k);
    const sized = (value: number, of: number, most: number) => most * Math.max(1 / 3, Math.abs(value) / of);
    const typed = (k: number, value: number) => ((member.end === 'start') === (k === 0) ? value : -value);
    let axisEnd = gap;
    if (Math.abs(force[0]) >= forceFloor) {
      const dir = outward.clone().multiplyScalar(Math.sign(force[0]) * Math.sign(axes[0].dot(outward)));
      const length = sized(force[0], largest, longest);
      const pulls = dir.dot(outward) > 0;
      group.add(new THREE.ArrowHelper(dir, along(pulls ? gap : gap + length), length, COLORS.load, head, width));
      axisEnd = gap + length;
      group.add(label(`N ${fmt(typed(0, force[0]), 'kN')}`, COLORS.load, along(axisEnd + aside), Math.abs(force[0]) / largest));
      axisEnd += 2.5 * aside;
    }
    if (Math.abs(moment[0]) >= momentFloor) {
      const sign = Math.sign(moment[0]) * Math.sign(axes[0].dot(outward));
      const length = sized(moment[0], largestMoment, 0.7 * longest);
      double(outward.clone().multiplyScalar(sign), along(sign > 0 ? axisEnd : axisEnd + length), length);
      group.add(label(`Mx ${fmt(moment[0], 'kN·m')}`, COLORS.moment, along(axisEnd + length + aside), Math.abs(moment[0]) / largestMoment));
      axisEnd += length + 2.5 * aside;
    }
    const shears = along(gap + aside);
    for (const k of [1, 2] as const) {
      if (Math.abs(force[k]) < forceFloor) continue;
      const dir = axes[k].clone().multiplyScalar(Math.sign(force[k]));
      const length = sized(force[k], largest, longest);
      const tail = shears.clone().addScaledVector(dir, -length);
      group.add(new THREE.ArrowHelper(dir, tail, length, COLORS.load, head, width));
      group.add(label(`${k === 1 ? 'Vy' : 'Vz'} ${fmt(typed(k, force[k]), 'kN')}`, COLORS.load, tail.clone().addScaledVector(dir, -aside), Math.abs(force[k]) / largest));
    }
    const bending = along(Math.max(axisEnd, gap + aside + 0.5 * longest));
    for (const k of [1, 2] as const) {
      if (Math.abs(moment[k]) < momentFloor) continue;
      const dir = axes[k].clone().multiplyScalar(Math.sign(moment[k]));
      const length = sized(moment[k], largestMoment, 0.7 * longest);
      double(dir, bending, length);
      group.add(label(`${k === 1 ? 'My' : 'Mz'} ${fmt(moment[k], 'kN·m')}`, COLORS.moment, bending.clone().addScaledVector(dir, length + aside), Math.abs(moment[k]) / largestMoment));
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
      group.add(label(`R ${fmt(magnitude, 'kN')}`, COLORS.reaction, (away ? tail.clone().addScaledVector(dir, length) : tail).clone().addScaledVector(dir, away ? 0.04 * size : -0.04 * size), 2));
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
