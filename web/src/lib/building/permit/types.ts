import type { P2 } from '../wall-bodies';

/** What a room is for, as the codes sort them. */
export const PURPOSES = ['living', 'bedroom', 'study', 'kitchen', 'cooking', 'bath', 'toilet', 'laundry', 'storage', 'passage', 'open', 'hall', 'entrance', 'stair', 'lift', 'plant', 'court', 'parking', 'shop'] as const;
export type Purpose = (typeof PURPOSES)[number];
/** Shared by the building, so that no dwelling is asked of them. */
export const COMMON: ReadonlySet<string> = new Set<Purpose>(['hall', 'entrance', 'stair', 'lift', 'plant', 'court', 'parking', 'shop']);
export const PERMANENT: ReadonlySet<string> = new Set<Purpose>(['living', 'bedroom', 'study']);

/** The lot and what its records say of it. What nobody stated is left out, and is asked for. */
export interface Lot {
  outline: P2[];
  /** The side on the street: from this corner to the next. */
  front: number;
  /** The height of the lot's datum in the project, m. */
  datum: number;
  unit?: string;
  street?: number;
  /** Between the midpoints of the block's opposite street lines, m. */
  blockDepth?: number;
  blockSpecial?: boolean;
  corner?: boolean;
  nearCorner?: boolean;
  /** The internal front and basement lines an administrative act sets for the block, from the street line, m. */
  inner?: number;
  basement?: number;
}

export interface PermitData {
  code: string;
  lot?: Lot;
  /** The whole building is one dwelling. */
  oneDwelling?: boolean;
  /** What the frame and the open leaf take from a door's hole, m. */
  doorLoss?: { width?: number; height?: number };
  /** What a window looks on, where the drawing does not settle it: by the opening's id. */
  looks?: Record<string, 'urban' | 'court'>;
}
