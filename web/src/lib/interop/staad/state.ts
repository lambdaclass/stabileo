import type { Findings } from '../report';
import type { XMaterial, XRelease, XSection, Vec3, Dof } from '../exchange';

export interface StaadMember { id: number; i: number; j: number }
export interface StaadShell { id: number; nodes: number[] }

/** A load as read, already in Stabileo's axes (global, or the member's own) and in SI units. */
export type RawLoad =
  | { kind: 'joint'; node: number; f: Vec3; m: Vec3 }
  | { kind: 'line'; member: number; frame: 'local' | 'global' | 'projected'; q1: Vec3; q2: Vec3; a?: number; b?: number }
  | { kind: 'point'; member: number; frame: 'local' | 'global'; p: Vec3; m?: Vec3; a: number }
  | { kind: 'temperature'; member: number; dt: number; dtz?: number; dty?: number }
  | { kind: 'pressure'; shell: number; frame: 'local' | 'global' | 'projected'; q: number; dir?: Vec3 }
  | { kind: 'floor'; ranges: Array<[number, number] | undefined>; fload: number; axis: 0 | 1 | 2; line: number };

export interface StaadCase {
  id: string;
  number: number;
  title: string;
  type: string;
  loads: RawLoad[];
  selfWeight?: { axis: 'X' | 'Y' | 'Z'; factor: number; members?: number[] };
  repeat?: Array<[number, number]>;
  reference?: Array<[string, number]>;
  line: number;
}

export interface StaadState {
  f: Findings;
  L: number;
  F: number;
  imperial: boolean;
  zUp: boolean;
  /** `SET SHEAR`: the analysis leaves shear deformation out. */
  noShear: boolean;
  joints: Map<number, Vec3>;
  members: Map<number, StaadMember>;
  shells: Map<number, StaadShell>;
  pmembers: Map<number, number[]>;
  materials: Map<string, XMaterial>;
  memberMaterial: Map<number, string>;
  memberOverrides: Map<number, Partial<XMaterial>>;
  shellMaterial: Map<number, string>;
  memberSection: Map<number, XSection>;
  shellThickness: Map<number, number>;
  beta: Map<number, number>;
  truss: Set<number>;
  behaviour: Map<number, 'tension' | 'compression'>;
  releases: Map<number, { i?: XRelease; j?: XRelease }>;
  offsets: Map<number, { frame: 'global' | 'local'; i?: Vec3; j?: Vec3 }>;
  supports: Map<number, { fixed: Record<Dof, boolean>; springs?: Partial<Record<Dof, number>> }>;
  cases: StaadCase[];
  references: Map<string, StaadCase>;
  combinations: Array<{ id: string; number: number; title: string; factors: Array<[number, number]>; line: number }>;
  userTables: Map<string, XSection>;
  groups: Map<string, number[]>;
  /** What the file's first line says it is: a plane, a floor or a truss keeps only some of the freedoms of each joint. */
  structure: 'SPACE' | 'PLANE' | 'FLOOR' | 'TRUSS';
  pdelta: boolean;
  /** The kind of load the data lines of the current case are. */
  sub: string;
  current: StaadCase | null;
}
