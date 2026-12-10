/**
 * What the layouts of the typologies share: vectors, the bolts and anchors with the capacities of
 * the clause modules, where a member's connected wall lies, which face of a support a member
 * reaches, and the draft a layout fills.
 */
import { boltAreaCm2, type BoltGrade } from '../bolted-joint';
import { boltStrength, holeOf } from '../typology/shared';
import { heldBy, type Connection, type Fastening, type WeldSpec } from '../../joint-study/connections';
import type { Axes, FeBoltInput, FeJointInput, FeMemberInput, FePlateInput, FeSection, Vec3 } from './types';
import { rootRadiusOf } from '../../joint-study/sections';
import type { Operation } from '../../joint-study/operations';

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
  /**
   * The length of the same profile in line with it on the other side of the joint is another bar,
   * joined to it by a connection, and not one member that goes on through.
   */
  alone?: boolean;
  /** Its axis runs this far from the node, in global axes: one part of a member of two set apart, as a purlin of a ridge pair. */
  eccentric?: Vec3;
  /** Corners cut away at the end that reaches the joint, mm: the top or bottom of the section over a length, to clear what it frames into. */
  copes?: JointCope[];
}

export interface JointCope {
  side: 'top' | 'bottom';
  length: number;
  depth: number;
}

/** The copes a section can take: those of an I or a channel, the only sections with flanges to cut back. */
export const copable = (s: FeSection | null) => s?.shape === 'i' || s?.shape === 'channel';

/** Whether `a` and `b` are the two lengths of one member that goes on through the joint: in line, of one profile, and neither stated apart. */
export const sameRun = (a: FeJointMember, b: FeJointMember) => a !== b && !a.alone && !b.alone && dot(outOf(a), outOf(b)) < -0.95 && sameSection(a.section, b.section) && sameOffset(a, b);

const sameOffset = (a: FeJointMember, b: FeJointMember) => {
  const [x, y] = [a.eccentric ?? [0, 0, 0], b.eccentric ?? [0, 0, 0]];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 1e-6;
};

/** Whether `a` and `b` are two parts of one member of two set apart, side by side. */
export const pairedParts = (a: FeJointMember, b: FeJointMember) => a !== b && !!a.eccentric && !!b.eccentric && dot(outOf(a), outOf(b)) > 0.95 && sameSection(a.section, b.section);

export interface FeJointSpec {
  origin: Vec3;
  members: FeJointMember[];
  /** How each member is joined to what carries it. */
  connections: Connection[];
  /** Stiffeners, doublers and openings laid once the connections have laid their plates (`joint-study/operations.ts`). */
  operations?: readonly Operation[];
  /** One entry per combination: each member's N, Vy, Vz, Mx, My, Mz at the node, kN and kN·m. */
  cases: { id: string; forces: Map<number, [number, number, number, number, number, number]> }[];
  /** Yield and ultimate stress of the connection's plates, MPa; a mild steel when left out. */
  plate?: { fy: number; fu: number };
  /** The strength of the weld metal, MPa. */
  weldFexx?: number;
  /** Fillets take their directional strength, 1 + 0.5 sin^1.5 θ (J2-5). */
  weldDirectional?: boolean;
  /** The plates follow their deflection out of their plane (GMNA). */
  geometric?: boolean;
  /** The length plastic strain is averaged over, m. */
  strainLength?: number;
  /** Welds checked by the stress at a point of the seam instead of over its segments. */
  weldStress?: 'peak';
  /** The coefficient of friction between plates pressed on each other. */
  friction?: number;
  /** With `geometric`, the plates start out of true in a mode of buckling (GMNIA); amplitude in m. */
  imperfection?: { mode: number; amplitude: number | null; reversed: boolean } | null;
  corotational?: boolean;
  /** Factor on the engine's own mesh size: above one for a coarser, quicker model. */
  meshFactor?: number;
  /** Look for the multiple of the forces at which the joint reaches a limit, up to this many times them. */
  limitUpTo?: number;
}

export const MM = 1e-3;
/** Facets round a circular hollow section, as the engine lays them (`PIPE_FACETS` in `section.rs`). */
export const PIPE_FACETS = 16;
export const MPA = 1e3;
const ANCHOR_FU = 370;
export const ANCHOR_EMBEDMENT = 0.3;
export const END_COVER = 0.02;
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
export function connectedWall(s: FeSection): { name: string; y: number; thickness: number; freeSide: 1 | -1; middle: number; clear: number } | null {
  const r = rootRadiusOf(s);
  switch (s.shape) {
    case 'i': return { name: 'web', y: 0, thickness: s.tw, freeSide: 1, middle: 0, clear: s.h - 2 * (s.tf + r) };
    case 'tee': {
      const stem = s.h - s.tf / 2, top = (stem * s.tw * stem) / (2 * (s.b * s.tf + stem * s.tw));
      return { name: 'web', y: 0, thickness: s.tw, freeSide: 1, middle: top - stem / 2 - s.tf / 4 - r / 2, clear: s.h - s.tf - r };
    }
    case 'flat': return { name: 'plate', y: 0, thickness: s.t, freeSide: 1, middle: 0, clear: s.b };
    case 'channel': {
      const reach = s.b - s.tw / 2, area = 2 * reach * s.tf + (s.h - s.tf) * s.tw;
      return { name: 'web', y: -(reach * reach * s.tf) / area, thickness: s.tw, freeSide: -1, middle: 0, clear: s.h - 2 * (s.tf + r) };
    }
    case 'angle': {
      const up = s.h - s.t / 2, out = s.b - s.t / 2, area = (up + out) * s.t;
      return { name: 'leg', y: -(out * out * s.t) / (2 * area), thickness: s.t, freeSide: -1, middle: up / 2 - (up * up * s.t) / (2 * area) + s.t / 4 + r / 2, clear: s.h - s.t - r };
    }
    case 'box': case 'pipe': return null;
  }
}

function yieldOf(grade: BoltGrade) { return grade === 'A490' ? 895 : grade === 'A325' ? 635 : 250; }

export function bolt(id: string, position: Vec3, direction: Vec3, d: number, grade: BoltGrade): FeBoltInput {
  const b = boltStrength(d, grade);
  return {
    id, position, direction,
    diameter: d * MM, holeDiameter: holeOf(d) * MM, tensileArea: 0.78 * boltAreaCm2(d) * 1e-4, headDiameter: 1.7 * d * MM,
    yieldStress: yieldOf(grade) * MPA, tensionCapacity: b.tension, shearCapacity: b.shear, interaction: 'linear', bearingFactor: 0.75 * 2.4, tearOutFactor: 0.75 * 1.2,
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
  if (!s || s.shape === 'flat' || s.shape === 'pipe') return null;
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

export type Seam = NonNullable<FeJointInput['weldOverrides']>[number];

/** The walls of a section as the engine names them (`fem/connection/section.rs`). */
export function wallsOf(s: FeSection): string[] {
  switch (s.shape) {
    case 'i': case 'channel': return ['topFlange', 'bottomFlange', 'web'];
    case 'tee': return ['topFlange', 'web'];
    case 'angle': return ['leg', 'foot'];
    case 'box': return ['topFlange', 'bottomFlange', 'leftWeb', 'rightWeb'];
    case 'flat': return ['plate'];
    case 'pipe': return Array.from({ length: PIPE_FACETS }, (_, k) => `facet${k + 1}`);
  }
}

/** The seam between the edge of `part` and `to`, welded as given. */
export const seam = (part: string, to: string, weld: WeldSpec): Seam =>
  (weld.type === 'butt' ? { part, to, kind: 'butt' } : { part, to, kind: 'fillet', throat: Math.SQRT1_2 * weld.leg * MM, sides: weld.sides });

/** A fillet along the edges of `part` where it lies flat on `to`. */
export const lapSeam = (part: string, to: string, weld: Extract<Fastening, { by: 'weld' }>): Seam =>
  ({ part, to, kind: 'fillet', throat: Math.SQRT1_2 * weld.leg * MM, sides: 'one' });

/**
 * Where along `axis` two lengths of one member may meet at the joint: the node when no bolt is
 * there, or the nearest point that keeps every bolt off the seam, which a hole cannot straddle.
 */
export function splitClear(bolts: readonly FeBoltInput[], origin: Vec3, axis: Vec3, footprints: readonly { at: number; clear: number }[] = []): number {
  const taken = [...bolts.map((b) => ({ at: dot(sub(b.position, origin), axis), clear: b.headDiameter / 2 + END_COVER })), ...footprints];
  const free = (s: number) => taken.every((b) => Math.abs(b.at - s) >= b.clear);
  if (free(0)) return 0;
  const candidates = taken.flatMap((b) => [b.at - b.clear, b.at + b.clear]).sort((a, b) => Math.abs(a) - Math.abs(b));
  return candidates.find(free) ?? 0;
}

/** What a layout fills: the members as stubs, the connections' plates and bolts, and what holds the joint. */
export interface Draft {
  readonly spec: FeJointSpec;
  readonly plateSteel: string;
  readonly members: FeMemberInput[];
  readonly plates: FePlateInput[];
  readonly bolts: FeBoltInput[];
  /** Seams the engine is told how to join, where it would otherwise weld what it finds touching with the joint's own fillet. */
  readonly seams: Seam[];
  /** The members that carry others. Their stubs are laid once every connection has placed its plates. */
  readonly carriers: FeJointMember[];
  foundation: FeJointInput['foundation'];
  of(id: number): FeJointMember | undefined;
  /** The members a connection turned about their own axis to sit on what they are joined to, with their new axes. */
  readonly turnedAxes: Map<number, Axes>;
  /** The axes of `m` as laid out: turned when a connection turned it. */
  axesOf(m: FeJointMember): Axes;
  /** Whether a connection of the joint holds `m` by its end. */
  held(m: FeJointMember): boolean;
  carry(...members: FeJointMember[]): void;
  /** The name of a part of connection `c`: its own where the joint has one connection, told apart by the member it holds where it has several. */
  name(c: Connection, part: string): string;
  /** Whether `m` goes on through the joint as another member of the same section. */
  continues(m: FeJointMember): boolean;
  /** A stub of `m` from `offset` along it, cut square or by a plane (a point and the normal towards what is kept). */
  member(m: FeJointMember, offset: number, length: number, cut?: [Vec3, Vec3]): FeMemberInput;
  /** A supporting member long enough for the plates and bolts laid so far, run on past the node when it ends there; one of two lengths of a member that goes on through starts at `split`, along its own direction. */
  stub(m: FeJointMember, split?: number): FeMemberInput;
  /** What each seat set on a wall of the member it rests on: the parts that stand there and the corners they cover on its face, lifted together when a plate comes in under them. */
  readonly seated: { on: number; wall: string; up: Vec3; parts: string[]; bolts: string[]; foot: string | null; corners: Vec3[] }[];
  /** Members cut at a plane through the joint, a point and the normal towards the part kept: the chords of an apex at their bisector. */
  cuts: Map<number, [Vec3, Vec3]>;
  plate(id: string, origin: Vec3, u: Vec3, v: Vec3, width: number, height: number, thickness: number): void;
  /** Weld the end of `m` to `to`: its flanges with one weld and its other walls with another. */
  weldEnd(m: FeJointMember, to: string, flange: WeldSpec, web: WeldSpec): void;
}

export function draftOf(spec: FeJointSpec, steel: (fy: number, fu: number) => string, plateSteel: string): Draft {
  const members: FeMemberInput[] = [], plates: FePlateInput[] = [], bolts: FeBoltInput[] = [], seams: Seam[] = [], carriers: FeJointMember[] = [];
  const turnedAxes = new Map<number, Axes>();
  const cuts = new Map<number, [Vec3, Vec3]>();
  const axesOf = (m: FeJointMember) => turnedAxes.get(m.id) ?? m.axes;
  const member: Draft['member'] = (m, offset, length, cut) =>
    ({ id: `m${m.id}`, section: m.section!, steel: steel(m.fy, m.fu), node: m.eccentric ? add(spec.origin, m.eccentric) : spec.origin, axes: axesOf(m), end: m.end, offset, length, ...(cut ? { cut } : {}), ...(m.pinned ? { rotationsHeld: true } : {}),
      ...(m.copes?.length && copable(m.section) ? { copes: m.copes.map((c) => ({ side: c.side, length: c.length * MM, depth: c.depth * MM })) } : {}),
      ...(rootRadiusOf(m.section) ? { rootRadius: rootRadiusOf(m.section) } : {}) });
  const through = (m: FeJointMember) => spec.members.some((o) => sameRun(o, m));
  return {
    spec, plateSteel, members, plates, bolts, seams, carriers, turnedAxes, axesOf, foundation: null, member, continues: through, cuts, seated: [],
    of: (id) => spec.members.find((m) => m.id === id),
    held: (m) => spec.connections.some((c) => heldBy(c).includes(m.id)),
    carry(...list) { for (const m of list) if (!carriers.includes(m)) carriers.push(m); },
    name: (c, part) => (spec.connections.length > 1 ? `${part}~${c.member}` : part),
    stub(m, split) {
      const axis = outOf(m);
      let behind = 0, ahead = 0;
      const reachTo = (along: number) => { behind = Math.min(behind, along); ahead = Math.max(ahead, along); };
      for (const plate of plates) for (const [x, y] of plate.outline) reachTo(dot(sub(add(add(plate.origin, plate.u, x), plate.v, y), spec.origin), axis));
      for (const b of bolts) for (const sgn of [1, -1]) reachTo(dot(sub(b.position, spec.origin), axis) + sgn * (b.headDiameter + END_COVER));
      for (const other of members) {
        const o = spec.members.find((x) => `m${x.id}` === other.id);
        if (!o || o === m) continue;
        const reach = dot(outOf(o), axis) * other.offset, half = depthOf(other.section) / 2;
        behind = Math.min(behind, reach - half);
        ahead = Math.max(ahead, reach + half);
      }
      if (split !== undefined) return member(m, split, Math.max(0, ahead - split) + depthOf(m.section!));
      const cut = cuts.get(m.id);
      if (cut) return member(m, 0, ahead + depthOf(m.section!), cut);
      const back = behind === 0 ? 0 : END_COVER - behind;
      return member(m, -back, back + ahead + depthOf(m.section!));
    },
    plate(id, origin, u, v, width, height, thickness) {
      plates.push({ id, origin, u, v, outline: rectangle(width, height), thickness, steel: plateSteel });
    },
    weldEnd(m, to, flange, web) {
      for (const wall of wallsOf(m.section!)) seams.push(seam(`m${m.id}/${wall}`, to, wall.endsWith('Flange') ? flange : web));
    },
  };
}

/** Of the members given, the one that leaves the joint most steeply downwards: the one that carries the others. */
export const lowest = (list: readonly FeJointMember[]) => [...list].sort((a, b) => outOf(a)[2] - outOf(b)[2])[0]!;
