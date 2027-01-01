import type { Frame103 } from '../../codes/inpres103/column';
import type { FaceMoments103 } from '../../codes/inpres103/beam';
import type { ColumnDemand } from '../column-row';
import type { WallDemand } from '../wall-row';

/** What each earthquake case alone gives a span at its nodes, kN·m sagging positive, and its largest shear, kN. */
export interface BeamQuake { start: number[]; end: number[]; v: number[] }

/** The slab's bars along a span on one side of it, cm² a metre in both layers, with what bounds their reach, m. */
export interface SlabSteel { side: 1 | -1; perMetre: number; hs: number; depth: number; clear?: number; next?: number }

/** What a span takes from the whole frame: the gravity shear that comes with the earthquake, kN, and the earthquake's own actions. */
export interface BeamFrame103 { gravity: { max: number; min: number }; quake: BeamQuake }

export interface AxisQuake { top: number[]; bottom: number[]; v: number[]; /** The gravity that comes with it, kN·m and kN. */ gravity: { top: number; bottom: number; v: number } }
/** What each earthquake case alone gives a storey of a column at its nodes, kN·m and kN: `x` bends along its h and `y` along its b. */
export interface ColumnFrame103 {
  x: AxisQuake; y: AxisQuake;
  /** The shear of each case in plan, kN. */
  push: Array<[number, number]>;
  /** The axial force of the gravity that comes with the earthquake, kN, compression positive. */
  gravity: { min: number; max: number };
  /** The combinations that carry the earthquake. */
  combos: string[];
  /** The earthquake cases, in the order every list above has them. */
  cases?: string[];
}

/** The way the earthquake pushes along an axis: with it or against it. */
export type Sense = 0 | 1;
export interface CapacityPoint { pu: number; mu: number; rm: number; sense: Sense }
export interface EndActions103 {
  /** Mu against each extreme of the axial force, with φ = 1; null where the section is let hinge. */
  points: CapacityPoint[] | null;
  /** Mu before Rm takes anything off, kN·m, and by the way the earthquake pushes. */
  whole: number;
  by: [number, number];
  omega: number;
  /** φob, or φoc under the first point of inflection. */
  phi: number;
}
export interface AxisActions103 {
  frame: Frame103;
  /** Its moments follow the hinge at the column's foot, not the beams'. */
  cantilever: boolean;
  /** Where the storey does not inflect, the lesser of its end moments over the larger. */
  far: number;
  top: EndActions103; bottom: EndActions103;
  /** Vu of a storey that hinges nowhere each way the earthquake pushes, with the least axial force it brings; the least of any, and what its elastic response asks over its own φ, kN. */
  shears: Array<{ v: number; pu: number }>; vLeast: number; vElastic?: number;
  /** What a hinge's moments under the combinations are raised by. */
  raise: number;
  /** Beside walls that take a third of the base shear or more: ωc·φob·VE + VG, φob·ME at its head, VG and the beam's depth there, kN, kN·m and m. */
  dual?: { v: number; head: number; gravity: number; hb: number };
}

/** What capacity design asks of a storey of a column. */
export interface ColumnActions103 {
  x: AxisActions103 | null; y: AxisActions103 | null;
  pu: { min: number; max: number };
  poe: { tension: number; compression: number; rv: number };
  hinge: { top: boolean; bottom: boolean };
  /** The head of the first storey, and in 2021 the foot of the last. */
  whole: { top: boolean; bottom: boolean };
  storey: number;
  storeys: { count: number; height: number; least: number };
  /** The shallowest beam over its head and at its foot, m. */
  beams: { top?: number; bottom?: number };
  /** The narrowest beam that bends it about each axis, m. */
  webs: { x?: number; y?: number };
  /** The hoops the storey over its head needs at its foot, cm² a metre about each axis: the joint takes no less (2.4.5). */
  over?: { x: number; y: number };
}

export type EndMoments = Record<'start' | 'end', FaceMoments103>;

/** What each load case alone puts on the walls and on every column, named by the case, and how the earthquake and its gravity take them. */
export interface FrameCases103 {
  walls: WallDemand[]; columns: ColumnDemand[];
  /** The cases that sway the building, the factor they are taken with and their base shear in plan, kN. */
  quakes: Array<{ name: string; factor: number; push: [number, number] }>;
  gravities: ReadonlyArray<ReadonlyArray<readonly [string, number]>>;
  dead: string[];
}

/** The walls' part of a case's base shear, and the height the walls that carry half of it reach, m. */
export interface WallShare103 { share: number; height: number }

/** The section the wall works as, along it: its length, m, the length its own web shears over with the columns at its ends, and the least of what stiffens them. */
export interface WallWhole103 { lw: number; web?: number; edge?: { b: number; area: number } }

/** The critical section of a wall as designed: φow, its Vu, kN, its Mn, kN·m, and its vertical steel, cm². */
export interface CriticalWall103 { phi: number; vu: number; mn: number; steel: number }

/** A pier in a coupled system: φow of the whole, A, the pier's part of the walls' overstrength, the storey's VE of all of them, kN, and the length of all, m, where they work as one wall. */
export interface CoupledPlace103 { phi: number; degree: number; part: number; v: number; whole?: number }

/** Where a storey of a wall stands in its system, and what the earthquake alone gives it there. */
export interface WallPlace103 {
  /** The storeys of the building, those of the wall and which of them this is, from one. */
  building: number; storeys: number; storey: number;
  /** hw and how far its base stands over the critical section, m. */
  height: number; above: number;
  whole?: WallWhole103;
  /** ME and VE, kN·m and kN, of the case that bends the critical section most. */
  quake: { m: number; v: number };
  /** VG, kN. */
  gravity: number;
  /** ηv: the walls' part of the base shear; and the moment that turns back over the wall, of the one at its foot. */
  share: number; head: number;
  /** Where the wall is part of a larger section: its neutral axis, m, its Mn, kN·m, and its vertical steel, cm². */
  axis?: number;
  section?: { mn: number; steel: number };
  /** Absent where this storey is its own critical section. */
  critical?: CriticalWall103;
  coupled?: CoupledPlace103;
}
