/**
 * Physical elements: a continuous beam, a column of several storeys, a slab, a wall, a brace.
 *
 * What an engineer draws and designs, above the analysis bars and shells that represent it. Kept
 * as model groups of kind `physicalMember`, whose data round-trips verbatim, so a file with
 * physical elements opens intact in a build that does not know them, and a kind added later
 * needs no new schema.
 */
export const PHYSICAL_GROUP_KIND = 'physicalMember' as const;

export type PhysicalKind = 'beam' | 'column' | 'brace' | 'slab' | 'wall' | (string & {});

/** Typologies a kind can take. Open: an unknown one is kept as it is. */
export const TYPOLOGIES: Record<string, readonly string[]> = {
  beam: ['dropped', 'flat', 'inverted', 'below', 'postTensioned', 'foundation', 'tie', 'strap', 'boundary', 'steel', 'timber'],
  column: ['concrete', 'steel', 'composite', 'timber'],
  brace: ['steel', 'timber'],
  slab: ['solid', 'joist', 'waffle', 'hollowCore', 'composite', 'postTensioned', 'onGrade', 'pending', 'ramp', 'stair'],
  wall: ['concrete', 'masonry', 'infill', 'partition', 'basement'],
};

/** Where the kind came from: a person said it, a generator made it, or it was read off the geometry. */
export type PhysicalProvenance = 'declared' | 'generator' | 'inferred';

export interface PhysicalData {
  kind: PhysicalKind;
  typology?: string;
  /** Level ids (`lib/model/grid.ts`) or, with no grid, the elevation as `z:<m>`. */
  levelFrom?: string;
  levelTo?: string;
  provenance: PhysicalProvenance;
  /** A basement wall's retained soil: grade, unit weight, K, surcharge, a plan point in the soil. */
  retains?: { gradeZ: number; gamma: number; k: number; surcharge: number; side?: { x: number; y: number } };
  /** The size a wall was meshed at, m, which meshing it again keeps. */
  meshSize?: number;
  /** A wall's openings, along its length from its start and up from its level, m. */
  openings?: Array<{ offset: number; width: number; sill: number; height: number }>;
  /** An inclined slab that is a stair flight: its risers, the last one arriving at the landing. */
  stair?: { steps: number };
  liveOccupancy?: 'escalera_otros';
  /** Read only from projects saved before slabs were plates: in PRO made plates (`platesFromMeshAtSolve`), in Basic 3D meshed in place by the solve (`deferred-slabs.ts`). */
  meshAtSolve?: { size: number; meshed: boolean; panel: number[] };
  /** A column's point that stays put when its section changes, as in the building's fixed-point picker. */
  fixedPoint?: [number, number];
  /** A beam that does not work with the slab as its flange: one below it, of steel or timber (`slabIsFlange`). */
  flange?: false;
  /** A post-tensioned beam's tendon: its profile along the span and its cover at the high and low points, m. */
  tendon?: { profile: 'parabolic' | 'straight'; cover: number };
  /** A slab's sides drawn on the plan, in its outline's order: carried by a beam, by a wall, continuous with the slab next to it, or free. */
  edges?: Array<'beam' | 'wall' | 'slab' | 'free'>;
}

export interface PhysicalDraft extends PhysicalData {
  name: string;
  elements: number[];
  plates: number[];
  quads: number[];
}
