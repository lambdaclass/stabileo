/**
 * What the layouts of the typologies share: vectors, the bolts and anchors with the capacities of
 * the clause modules, where a member's connected wall lies, which face of a support a member
 * reaches, and the draft a layout fills.
 */
import { boltAreaCm2, type BoltGrade } from '../bolted-joint';
import { boltStrength, holeOf } from '../typology/shared';
import type { Typology, TypologyParams } from '../typology/types';
import type { Axes, FeBoltInput, FeJointInput, FeMemberInput, FePlateInput, FeSection, Vec3 } from './types';

export interface FeJointMember {
  id: number;
  kind: 'column' | 'beam' | 'brace';
  section: FeSection | null;
  /** Yield and ultimate stress, MPa. */
  fy: number;
  fu: number;
  axes: Axes;
  end: 'start' | 'end';
  /** It brings no moment to the joint: a truss bar, or an end released in the frame. */
  pinned?: boolean;
}

export interface FeJointSpec {
  origin: Vec3;
  members: FeJointMember[];
  typology: Typology;
  params: TypologyParams;
  mainId?: number;
  /** One entry per combination: each member's N, Vy, Vz, Mx, My, Mz at the node, kN and kN·m. */
  cases: { id: string; forces: Map<number, [number, number, number, number, number, number]> }[];
  /** Concrete under a base, MPa. */
  concreteFc?: number;
  /** Factor on the engine's own mesh size: above one for a coarser, quicker model. */
  meshFactor?: number;
  /** Look for the multiple of the forces at which the joint reaches a limit, up to this many times them. */
  limitUpTo?: number;
}

export const MM = 1e-3;
export const MPA = 1e3;
const ANCHOR_FU = 370;
const ANCHOR_EMBEDMENT = 0.3;
const END_COVER = 0.02;
const WEB_CLEARANCE = 0.005;

export const add = (a: Vec3, b: Vec3, s = 1): Vec3 => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => add(a, b, -1);
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const neg = (a: Vec3): Vec3 => scale(a, -1);
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec3): Vec3 => scale(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
export const rectangle = (w: number, h: number): [number, number][] => [[0, 0], [w, 0], [w, h], [0, h]];

export const sameSection = (a: FeSection | null, b: FeSection | null) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);

/** The direction of a member out of the joint. */
export const outOf = (m: Pick<FeJointMember, 'axes' | 'end'>): Vec3 => (m.end === 'start' ? m.axes[0] : neg(m.axes[0]));

export const depthOf = (s: FeSection) => (s.shape === 'flat' ? s.b : Math.max(s.h, s.b));

/**
 * Where the middle of a section's outline lies from its centroid, along its local y and z: zero
 * for the sections with two axes of symmetry, off it for a channel, an angle and a tee.
 */
export function outlineCentre(s: FeSection): [number, number] {
  switch (s.shape) {
    case 'channel': {
      const reach = s.b - s.tw / 2, area = 2 * reach * s.tf + (s.h - s.tf) * s.tw, back = -(reach * reach * s.tf) / area;
      return [back - s.tw / 2 + s.b / 2, 0];
    }
    case 'angle': {
      const up = s.h - s.t / 2, out = s.b - s.t / 2, area = (up + out) * s.t;
      return [-(out * out * s.t) / (2 * area) - s.t / 2 + s.b / 2, -(up * up * s.t) / (2 * area) - s.t / 2 + s.h / 2];
    }
    case 'tee': {
      const stem = s.h - s.tf / 2, top = (stem * s.tw * stem) / (2 * (s.b * s.tf + stem * s.tw));
      return [0, top + s.tf / 2 - s.h / 2];
    }
    default: return [0, 0];
  }
}

/** A section as the typologies' own layouts read it, mm. */
export const sized = (s: FeSection) => (s.shape === 'i' || s.shape === 'channel' || s.shape === 'tee'
  ? { d: s.h / MM, bf: s.b / MM, tf: s.tf / MM, tw: s.tw / MM }
  : s.shape === 'flat' ? { d: s.b / MM, bf: s.t / MM, tf: s.t / MM, tw: s.t / MM } : { d: s.h / MM, bf: s.b / MM, tf: s.t / MM, tw: s.t / MM });

/**
 * The wall of a member a plate is bolted to (the web of an I, a channel or a tee, the upright leg
 * of an angle, a flat itself): where its mid-line lies along the member's local y, its thickness,
 * the side of it that is free (the back of a channel or an angle), the local z of the middle of its
 * flat part, where a line of bolts goes, and the height of that flat part. The engine places the
 * walls (`fem/connection/section.rs`); a test holds the two together.
 */
export function connectedWall(s: FeSection): { y: number; thickness: number; freeSide: 1 | -1; middle: number; clear: number } | null {
  switch (s.shape) {
    case 'i': return { y: 0, thickness: s.tw, freeSide: 1, middle: 0, clear: s.h - 2 * s.tf };
    case 'tee': {
      const stem = s.h - s.tf / 2, top = (stem * s.tw * stem) / (2 * (s.b * s.tf + stem * s.tw));
      return { y: 0, thickness: s.tw, freeSide: 1, middle: top - stem / 2 - s.tf / 4, clear: s.h - s.tf };
    }
    case 'flat': return { y: 0, thickness: s.t, freeSide: 1, middle: 0, clear: s.b };
    case 'channel': {
      const reach = s.b - s.tw / 2, area = 2 * reach * s.tf + (s.h - s.tf) * s.tw;
      return { y: -(reach * reach * s.tf) / area, thickness: s.tw, freeSide: -1, middle: 0, clear: s.h - 2 * s.tf };
    }
    case 'angle': {
      const up = s.h - s.t / 2, out = s.b - s.t / 2, area = (up + out) * s.t;
      return { y: -(out * out * s.t) / (2 * area), thickness: s.t, freeSide: -1, middle: up / 2 - (up * up * s.t) / (2 * area) + s.t / 4, clear: s.h - s.t };
    }
    case 'box': return null;
  }
}

function yieldOf(grade: BoltGrade) { return grade === 'A490' ? 895 : grade === 'A325' ? 635 : 250; }

export function bolt(id: string, position: Vec3, direction: Vec3, d: number, grade: BoltGrade): FeBoltInput {
  const b = boltStrength(d, grade);
  return {
    id, position, direction,
    diameter: d * MM, holeDiameter: holeOf(d) * MM, tensileArea: 0.78 * boltAreaCm2(d) * 1e-4, headDiameter: 1.7 * d * MM,
    yieldStress: yieldOf(grade) * MPA, tensionCapacity: b.tension, shearCapacity: b.shear, interaction: 'linear', bearingFactor: 0.75 * 2.4,
  };
}

export function anchor(id: string, position: Vec3, direction: Vec3, d: number): FeBoltInput {
  const area = Math.PI * d * d / 4 * 1e-6;
  return {
    id, position, direction,
    diameter: d * MM, holeDiameter: (d + 6) * MM, tensileArea: 0.78 * area, headDiameter: 2.2 * d * MM,
    yieldStress: 0.6 * ANCHOR_FU * MPA, tensionCapacity: 0.75 * 0.75 * ANCHOR_FU * MPA * area, shearCapacity: 0.75 * 0.4 * ANCHOR_FU * MPA * area, interaction: 'linear', bearingFactor: 0.75 * 2.4,
    anchored: ANCHOR_EMBEDMENT,
  };
}

export interface SupportFace {
  /** Out of the support, towards the member that reaches it. */
  normal: Vec3;
  /** From the support's axis to the face. */
  distance: number;
  /** The width free on the face: the flange's, or what the flanges leave of the web. */
  clear: number;
  web: boolean;
}

/**
 * The face of `support` a member leaving the joint along `dir` reaches: a flange or the outside of
 * a wall, or the web of an I between its flanges. Null when the member runs along the support,
 * arrives more than ten degrees off the face's normal in the support's cross-section, or comes at
 * the open side of a channel, an angle or a tee, where there is no face.
 */
export function supportFace(support: FeJointMember, dir: Vec3): SupportFace | null {
  const s = support.section;
  if (!s || s.shape === 'flat') return null;
  const axis = support.axes[0];
  const across = add(dir, axis, -dot(dir, axis)), size = Math.hypot(across[0], across[1], across[2]);
  if (size < 0.5) return null;
  const z = dot(across, support.axes[2]) / size, y = dot(across, support.axes[1]) / size;
  const [cy, cz] = outlineCentre(s);
  const alongZ = Math.abs(z) > 0.985, alongY = Math.abs(y) > 0.985;
  if (!alongZ && !alongY) return null;
  const sign = Math.sign(alongZ ? z : y);
  const normal = scale(support.axes[alongZ ? 2 : 1], sign);
  if (alongZ) {
    if (s.shape === 'angle' && sign > 0) return null;
    if (s.shape === 'tee' && sign < 0) return null;
    return { normal, distance: sign * cz + s.h / 2, clear: s.b, web: false };
  }
  if (s.shape === 'box') return { normal, distance: s.b / 2, clear: s.h, web: false };
  if (s.shape === 'i') return { normal, distance: s.tw / 2, clear: s.h - 2 * s.tf - 2 * WEB_CLEARANCE, web: true };
  if (s.shape === 'tee') return { normal, distance: s.tw / 2, clear: s.h - s.tf - WEB_CLEARANCE, web: true };
  if (sign < 0) return { normal, distance: s.b / 2 - cy, clear: s.h, web: false };
  return null;
}

/** What a layout fills: the members as stubs, the connection's plates and bolts, and what holds the joint. */
export interface Draft {
  readonly spec: FeJointSpec;
  /** The member the connection is detailed for. */
  readonly main: FeJointMember;
  /** The connection plates' thickness, m. */
  readonly t: number;
  readonly plateSteel: string;
  readonly members: FeMemberInput[];
  readonly plates: FePlateInput[];
  readonly bolts: FeBoltInput[];
  /** Seams the engine is told how to join, where it would otherwise weld what it finds touching. */
  readonly seams: NonNullable<FeJointInput['weldOverrides']>;
  foundation: FeJointInput['foundation'];
  bearing: string | null;
  /** Whether `m` goes on through the joint as another member of the same section. */
  continues(m: FeJointMember): boolean;
  /** A stub of `m` from `offset` along it, cut square or by a plane (a point and the normal towards what is kept). */
  member(m: FeJointMember, offset: number, length: number, cut?: [Vec3, Vec3]): FeMemberInput;
  /** A supporting member long enough for the plates laid so far, run on past the node when it ends there. */
  stub(m: FeJointMember): FeMemberInput;
  plate(id: string, origin: Vec3, u: Vec3, v: Vec3, width: number, height: number, thickness?: number): void;
}

export function draftOf(spec: FeJointSpec, main: FeJointMember, steel: (fy: number, fu: number) => string, plateSteel: string): Draft {
  const members: FeMemberInput[] = [], plates: FePlateInput[] = [], bolts: FeBoltInput[] = [];
  const member: Draft['member'] = (m, offset, length, cut) =>
    ({ id: `m${m.id}`, section: m.section!, steel: steel(m.fy, m.fu), node: spec.origin, axes: m.axes, end: m.end, offset, length, ...(cut ? { cut } : {}), ...(m.pinned ? { rotationsHeld: true } : {}) });
  const through = (m: FeJointMember) => spec.members.some((o) => o !== m && dot(outOf(o), outOf(m)) < -0.95 && sameSection(o.section, m.section));
  const t = spec.params.plateT * MM;
  return {
    spec, main, t, plateSteel, members, plates, bolts, seams: [], foundation: null, bearing: null, member, continues: through,
    stub(m) {
      const axis = outOf(m);
      let behind = 0, ahead = 0;
      for (const plate of plates) for (const [x, y] of plate.outline) {
        const along = dot(sub(add(add(plate.origin, plate.u, x), plate.v, y), spec.origin), axis);
        behind = Math.min(behind, along);
        ahead = Math.max(ahead, along);
      }
      const back = through(m) || behind === 0 ? 0 : END_COVER - behind;
      return member(m, -back, back + ahead + depthOf(m.section!));
    },
    plate(id, origin, u, v, width, height, thickness = t) {
      plates.push({ id, origin, u, v, outline: rectangle(width, height), thickness, steel: plateSteel });
    },
  };
}

/** Of the members given, the one that leaves the joint most steeply downwards: the one that carries the others. */
export const lowest = (list: readonly FeJointMember[]) => [...list].sort((a, b) => outOf(a)[2] - outOf(b)[2])[0]!;
