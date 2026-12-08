/**
 * The balance of a joint's forces at its node. Each member brings its end forces in its own axes,
 * as the frame analysis gives them (N positive in tension); the force and moment it puts on the
 * joint at the node are those the engine applies at its cut end with no lever. Forces typed by
 * hand need not balance: the member the joint bears on then takes the difference. `balanced`
 * gives that member the forces that close the balance.
 */
import type { Forces6, StudyMember } from './study';

type Vec3 = [number, number, number];

const on = (m: Pick<StudyMember, 'axes'>, local: Vec3): Vec3 => [0, 1, 2].map((c) => m.axes[0][c]! * local[0] + m.axes[1][c]! * local[1] + m.axes[2][c]! * local[2]) as Vec3;
const into = (m: Pick<StudyMember, 'axes'>, global: Vec3): Vec3 => [0, 1, 2].map((k) => m.axes[k][0]! * global[0] + m.axes[k][1]! * global[1] + m.axes[k][2]! * global[2]) as Vec3;

/** The force and moment, in global axes, a member's end forces put on the joint at its node. */
export function atNode(m: Pick<StudyMember, 'axes' | 'end'>, f: Forces6): { force: Vec3; moment: Vec3 } {
  const [n, vy, vz, mx, my, mz] = f;
  const s = m.end === 'start' ? 1 : -1;
  return { force: on(m, [s * n, -s * vy, -s * vz]), moment: on(m, [-s * mx, -s * my, -s * mz]) };
}

/** What the forces of `members` leave out of balance at the node, in global axes: zero when they balance. */
export function imbalance(members: readonly Pick<StudyMember, 'id' | 'axes' | 'end'>[], forces: Readonly<Record<number, Forces6>>): { force: Vec3; moment: Vec3 } {
  const force: Vec3 = [0, 0, 0], moment: Vec3 = [0, 0, 0];
  for (const m of members) {
    const f = forces[m.id];
    if (!f) continue;
    const at = atNode(m, f);
    for (let k = 0; k < 3; k++) { force[k] += at.force[k]; moment[k] += at.moment[k]; }
  }
  return { force, moment };
}

/** The forces of `bearing` that balance the joint with those of the other members as they are. */
export function balanced(members: readonly Pick<StudyMember, 'id' | 'axes' | 'end'>[], forces: Readonly<Record<number, Forces6>>, bearing: number): Forces6 {
  const b = members.find((m) => m.id === bearing)!;
  const rest = imbalance(members.filter((m) => m.id !== bearing), forces);
  const f = into(b, rest.force.map((v) => -v) as Vec3), m = into(b, rest.moment.map((v) => -v) as Vec3);
  const s = b.end === 'start' ? 1 : -1;
  return [s * f[0], -s * f[1], -s * f[2], -s * m[0], -s * m[1], -s * m[2]].map((v) => (Math.abs(v) < 1e-9 ? 0 : v)) as Forces6;
}
