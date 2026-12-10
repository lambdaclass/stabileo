/**
 * How the members of a joint are joined, piece by piece: each connection takes one member to
 * what carries it, with the plates it uses and, for each seam, whether it is bolted or welded and
 * how. A joint has as many connections as it has members to hold.
 *
 * Lengths in millimetres, as bolts, plates and welds are named.
 */
import type { BoltGrade } from '../connection/bolted-joint';

export interface WeldSpec {
  /** A fillet of the leg given, or a full penetration weld that makes the two parts one. */
  type: 'fillet' | 'butt';
  leg: number;
  sides: 'both' | 'one';
}

export interface BoltSpec {
  d: number;
  grade: BoltGrade;
  rows: number;
}

/** What joins two parts that lie flat on each other: bolts through both, or a fillet along the edges. */
export type Fastening = ({ by: 'bolts' } & BoltSpec) | ({ by: 'weld' } & WeldSpec);

interface Joined {
  id: number;
  /** The member this connection holds. */
  member: number;
  /** Its bolts slip-critical, with the faying surfaces of class A (μ = 0.30) or B (μ = 0.50), pretensioned as Table J.3.1 asks. */
  slip?: 'A' | 'B' | null;
}

/** A plate across the member's end, welded to it and bolted, or welded, to the face of what carries it. */
export interface EndPlateConnection extends Joined {
  kind: 'endPlate';
  to: number;
  plateT: number;
  /** The plate's width and height and the gauge of its bolts; null for the ones that follow from the member and the bolts. */
  width: number | null;
  height: number | null;
  gauge: number | null;
  join: Fastening;
  flangeWeld: WeldSpec;
  webWeld: WeldSpec;
  stiffeners: boolean;
  /** Where the plate reaches past the member's flanges, with a row of bolts there; flush when neither. Both when absent. */
  extension?: 'both' | 'top' | 'bottom' | 'none';
  /** A haunch welded under the bottom flange at the plate, depth and length in mm: a web of the member's thickness and a flange of its width along the slope. */
  haunch?: { depth: number; length: number } | null;
}

/** The member's end welded straight to the face of what carries it. */
export interface WeldedConnection extends Joined {
  kind: 'welded';
  to: number;
  flangeWeld: WeldSpec;
  webWeld: WeldSpec;
  stiffeners: boolean;
}

/** A plate welded to the face of what carries the member and bolted, or welded, to its web. */
export interface FinPlateConnection extends Joined {
  kind: 'finPlate';
  to: number;
  plateT: number;
  height: number | null;
  supportWeld: WeldSpec;
  join: Fastening;
}

/** Two members in line joined by cover plates on their flanges and plates on their webs. */
export interface SpliceConnection extends Joined {
  kind: 'splice';
  to: number;
  plateT: number;
  flanges: Fastening;
  web: Fastening;
}

/** A brace on a gusset plate welded to what carries it. */
export interface GussetConnection extends Joined {
  kind: 'gusset';
  to: number;
  plateT: number;
  supportWeld: WeldSpec;
  join: Fastening;
}

/** A column on its base plate, anchored to the concrete under it. */
export interface BasePlateConnection extends Joined {
  kind: 'basePlate';
  plateT: number;
  /** The plate along the column's depth and across it; null for the ones that follow from the column. */
  length: number | null;
  width: number | null;
  anchorD: number;
  anchors: number;
  flangeWeld: WeldSpec;
  webWeld: WeldSpec;
  /** The concrete's strength, MPa. */
  concreteFc: number;
  /** Ribs welded to the plate and the column: in the web's plane beyond the flanges, or also in the flanges' planes beyond their tips; thickness and height in mm. */
  ribs?: { layout: 'web' | 'cross'; t: number; height: number } | null;
  /** The concrete under the plate as a block in solids instead of a bed of springs: how far it reaches beyond the plate on every side and how deep it is, mm. */
  block?: { margin: number; depth: number } | null;
  /**
   * The concrete round the anchors, for their checks (ACI 318 chapter 17): how far the pedestal
   * reaches beyond the plate, how deep it is (mm), and whether it is taken as cracked. The block's
   * own sizes when the concrete is a block; the defaults when not stated.
   */
  pedestal?: { margin: number; depth: number; cracked: boolean; shear?: 'friction' | 'anchors' } | null;
  /** The anchors are set in holes drilled after the concrete instead of cast in with heads (ACI 318-25 17.6.2.2.1: kc = 7). */
  postInstalled?: boolean;
  /** Tension and shear on the anchors combined by the linear rule of ACI 318-25 17.8.3 instead of the five-thirds curve of R17.8. */
  interaction?: 'linear';
}

/** The pedestal a base plate stands on when none is stated: the column's shear taken by friction while it presses. */
export const DEFAULT_PEDESTAL = { margin: 150, depth: 600, cracked: true, shear: 'friction' } as const;

/** φ·μ of a steel plate on grout (AISC Design Guide 1). */
export const BASE_FRICTION = 0.75 * 0.55;

/**
 * One gusset in the plane of a truss, holding the members that arrive in that plane: each lies on
 * it by the wall in the plane and is bolted along its axis or welded round. The gusset lies on the
 * chord it carries them to, or is welded to the face of the column or beam that carries them.
 */
export interface TrussNodeConnection extends Joined {
  kind: 'trussNode';
  to: number;
  /** The members on the gusset, each with how it is joined to it; the first is `member`. */
  members: { id: number; join: Fastening }[];
  plateT: number;
  /** The gusset to a chord it lies on. */
  carrierJoin: Fastening;
  /** The gusset to the face of a column or beam it is welded to edge on. */
  carrierWeld: WeldSpec;
}

/**
 * Clip angles: an angle on one side of the member's web, or one each side, one leg on the web and
 * the other on the face of what carries the member, each leg bolted or welded on its own.
 */
export interface CleatConnection extends Joined {
  kind: 'cleat';
  to: number;
  /** The catalogue name of the angle. */
  angle: string;
  double: boolean;
  /** Along the member's depth; null for the one that follows from its web. */
  length: number | null;
  /** The legs to the face of what carries the member. */
  supportJoin: Fastening;
  /** The legs to the member's web. */
  memberJoin: Fastening;
}

/** A member lying on a wall of another, bolted through both or welded round: a purlin on a chord, a brace on a column flange. */
export interface LapConnection extends Joined {
  kind: 'lap';
  to: number;
  join: Fastening;
}

/**
 * A member that runs over another and rests on it, held by a short angle: one leg on the wall of
 * the carrier that faces up, the other on the member's web. A purlin on a chord or a rafter.
 */
export interface SeatConnection extends Joined {
  kind: 'seat';
  to: number;
  /** The catalogue name of the angle. */
  angle: string;
  /** Along the member; null for the one that follows from the wall it rests on. */
  length: number | null;
  /** The leg on the carrier. */
  supportJoin: Fastening;
  /** The leg on the member's web. */
  memberJoin: Fastening;
}

export type Connection = EndPlateConnection | WeldedConnection | FinPlateConnection | CleatConnection | SpliceConnection | GussetConnection | BasePlateConnection | TrussNodeConnection | LapConnection | SeatConnection;
export type ConnectionKind = Connection['kind'];
export const CONNECTION_KINDS: readonly ConnectionKind[] = ['endPlate', 'welded', 'cleat', 'finPlate', 'splice', 'gusset', 'trussNode', 'lap', 'seat', 'basePlate'];

/** The members a connection holds. */
export const heldBy = (c: Connection): number[] => (c.kind === 'trussNode' ? c.members.map((m) => m.id) : [c.member]);

/** The bolt diameters offered, mm. */
export const BOLT_DIAMETERS = [12, 16, 20, 22, 24, 27, 30];

export const fillet = (leg = 6, sides: WeldSpec['sides'] = 'both'): WeldSpec => ({ type: 'fillet', leg, sides });
export const bolts = (d = 20, rows = 2, grade: BoltGrade = 'A325'): Fastening => ({ by: 'bolts', d, grade, rows });
export const weldedLap = (leg = 6): Fastening => ({ by: 'weld', type: 'fillet', leg, sides: 'one' });

/** The size the bolts of a seam give its plate when the seam is welded instead: the same plate, with no holes. */
export const sizingBolts = (join: Fastening, rows = 3): BoltSpec => (join.by === 'bolts' ? join : { d: 20, grade: 'A325', rows });

export function defaultConnection(kind: ConnectionKind, id: number, member: number, to: number | null): Connection {
  const joined = { id, member };
  switch (kind) {
    case 'endPlate': return { ...joined, kind, to: to ?? member, plateT: 20, width: null, height: null, gauge: null, join: bolts(20, 2), flangeWeld: fillet(8), webWeld: fillet(6), stiffeners: false };
    case 'welded': return { ...joined, kind, to: to ?? member, flangeWeld: { type: 'butt', leg: 8, sides: 'both' }, webWeld: fillet(6), stiffeners: false };
    case 'finPlate': return { ...joined, kind, to: to ?? member, plateT: 10, height: null, supportWeld: fillet(6), join: bolts(20, 3) };
    case 'splice': return { ...joined, kind, to: to ?? member, plateT: 12, flanges: bolts(20, 2), web: bolts(20, 2) };
    case 'gusset': return { ...joined, kind, to: to ?? member, plateT: 10, supportWeld: fillet(6), join: bolts(16, 2) };
    case 'basePlate': return { ...joined, kind, plateT: 25, length: null, width: null, anchorD: 20, anchors: 4, flangeWeld: fillet(8), webWeld: fillet(6), concreteFc: 25 };
    case 'trussNode': return { ...joined, kind, to: to ?? member, members: [{ id: member, join: bolts(16, 3) }], plateT: 10, carrierJoin: bolts(16, 2), carrierWeld: fillet(6) };
    case 'lap': return { ...joined, kind, to: to ?? member, join: bolts(16, 2) };
    case 'cleat': return { ...joined, kind, to: to ?? member, angle: 'L 80x80x8', double: true, length: null, supportJoin: bolts(16, 2), memberJoin: bolts(16, 2) };
    case 'seat': return { ...joined, kind, to: to ?? member, angle: 'L 80x80x8', length: null, supportJoin: { by: 'weld', type: 'fillet', leg: 6, sides: 'one' }, memberJoin: bolts(12, 2) };
  }
}

/**
 * Whether a seam of the connection holds a member with a single bolt in line, which CIRSOC 301
 * allows at the cost of designing the bar with k = 1 and its eccentricity (Appendix 7, notes 1
 * and 3). End plates, splices and base plates count their bolts in pairs and never have one.
 */
export function singleBolt(c: Connection): boolean {
  const one = (j: Fastening) => j.by === 'bolts' && j.rows === 1;
  switch (c.kind) {
    case 'lap': case 'gusset': case 'finPlate': return one(c.join);
    case 'cleat': case 'seat': return one(c.memberJoin) || one(c.supportJoin);
    case 'trussNode': return c.members.some((m) => one(m.join)) || one(c.carrierJoin);
    default: return false;
  }
}

/** The member a connection joins its own to, when it has one. */
export const carrierOf = (c: Connection): number | null => (c.kind === 'basePlate' ? null : c.to);
