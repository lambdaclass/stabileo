import type { Vec3 } from '../solids';
import type { TypologyCheck } from '../../connection/typology';
import type { FabBar, Plate } from './fab';

export const JOINT_KINDS = ['base', 'endPlate', 'finPlate', 'knee', 'apex', 'splice', 'butt', 'gusset', 'seat', 'cap', 'crossing', 'open'] as const;
export type JointKind = (typeof JOINT_KINDS)[number];
/** Why a meeting of bars has no joint, or why the one drawn is not what the calculation takes. */
export const JOINT_WHYS = ['noDetail', 'skew', 'bearing', 'rigidAsPinned', 'tubesCross', 'passes', 'sideNotStated'] as const;
export type JointWhy = (typeof JOINT_WHYS)[number];
/** `holds` and `over` are the checks of the steel code; `unread` has no forces to be checked with; `unchecked` has no check of its own; `open` is still to be settled, for its reason. */
export const JOINT_STATES = ['holds', 'over', 'unresolved', 'unread', 'unchecked', 'open'] as const;
export type JointState = (typeof JOINT_STATES)[number];
export type PartKind = 'plate' | 'stiffener' | 'cleat' | 'filler' | 'tongue' | 'grout' | 'cap';
export interface Part extends Plate { kind: PartKind; /** The bar it is welded to in the shop; none where it goes loose to site. */ of?: string }
/** A bolt or an anchor: the middle of what it holds together, the way it points, its diameter and how much it goes through, m. */
export interface Bolt { at: Vec3; n: Vec3; d: number; grip: number; anchor?: number }
/** A fillet: its line, its leg, and the two ways its legs lie, m. */
export interface Weld { a: Vec3; b: Vec3; leg: number; p: Vec3; q: Vec3 }
export interface SteelJoint {
  id: string;
  node: number | null;
  at: Vec3;
  kind: JointKind;
  /** The bar that goes on, and those that stop at it or lie on it. */
  on: string | null; bars: string[];
  parts: Part[]; bolts: Bolt[]; welds: Weld[];
  state: JointState;
  /** What the joint sheet says of a design it cannot close, by its key. */
  reason?: string;
  why?: JointWhy;
  /** The largest ratio of its checks. */
  ratio?: number;
  /** From the axes of the calculation to where the bar stands, m. */
  off?: number;
  /** How much farther out it stands than the calculation takes, for the plates under it, m. */
  above?: number;
  /** Whether that way is up over a roof, or away from the building on a wall. */
  out?: boolean;
  /** The way a bar lies out from the one under it. */
  side?: Vec3;
  /** Its checks, where no joint sheet has them. */
  checks?: TypologyCheck[];
  typology?: string;
  /** What its bolts are made to. */
  grade?: string;
  /** The member of the calculation its forces were read at. */
  main?: number;
}
export interface SteelModel { bars: Map<string, FabBar>; joints: SteelJoint[]; /** Members of steel with no profile to draw. */ left: number[] }
