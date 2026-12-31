import type { Frame103 } from '../../codes/inpres103/column';
import type { FaceMoments103 } from '../../codes/inpres103/beam';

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
