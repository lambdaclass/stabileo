/**
 * A member whose section is two profiles set apart, as the pair of purlins at a ridge, is two
 * members in a joint: each its own profile where it stands, leaning as it leans, taking its share
 * of the member's forces. A connection then holds each one on its own.
 */
import { ARRANGEMENTS } from '../engine/generators/built-up-section';
import { resolveProfile } from '../engine/generators/profile-resolve';
import { profileSection } from './sections';
import { forcesIn } from '../connection/fe/walls';
import type { Axes, Vec3 } from '../connection/fe/types';
import type { Forces6, StudyMember } from './study';

/** The arrangements a joint takes apart into their profiles. */
const APART = new Set(['ridgeBack']);

const add3 = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/**
 * The parts of `m`, when its section is a pair a joint takes apart: ids `m.id·1000 + 1` and `+ 2`,
 * each with the share of the member's forces it takes. Null for any other section.
 */
export function partsOf(m: StudyMember, composition: { profileName: string; arrangement: string; gapMm: number; tiltDeg?: number } | undefined): StudyMember[] | null {
  if (!composition || !APART.has(composition.arrangement)) return null;
  const resolved = resolveProfile(composition.profileName), section = profileSection(composition.profileName);
  if (!resolved || !section) return null;
  const tilt = ((composition.tiltDeg ?? 0) * Math.PI) / 180;
  const places = ARRANGEMENTS[composition.arrangement as 'ridgeBack'].place(resolved.profile.extent, composition.gapMm / 1000, tilt);
  const [x, y, z] = m.axes;
  return places.map((p, k) => {
    const turn = (p.mirrorY ? Math.PI : 0) + (p.turn ?? 0), c = Math.cos(turn), s = Math.sin(turn);
    const axes: Axes = [x, add3([0, 0, 0], add3(y.map((v) => v * c) as Vec3, z, s), 1), add3(y.map((v) => -v * s) as Vec3, z, c)];
    return {
      ...m, id: m.id * 1000 + k + 1, name: `${m.name}·${k + 1}`, profile: composition.profileName, section, axes,
      eccentric: add3(y.map((v) => v * p.dy) as Vec3, z, p.dz), part: { element: m.id, share: 1 / places.length, axes: m.axes },
    };
  });
}

/** The forces of a part: its share of the member's, turned into its own axes. */
export function partForces(m: StudyMember, forces: Forces6): Forces6 {
  if (!m.part) return forces;
  return forcesIn(forces, m.part.axes, m.axes).map((v) => v * m.part!.share) as Forces6;
}
