/**
 * Which design a physical element's typology takes. Only `rc` is designed by the concrete rows; a
 * masonry wall, a precast plank floor, a post-tensioned member or a composite deck has rules of its
 * own and is never sized as if it were reinforced concrete.
 */
export type SheetRoute = 'rc' | 'masonry' | 'nonStructural' | 'precast' | 'prestressed' | 'composite' | 'pending';

const ROUTES: Record<string, Record<string, SheetRoute>> = {
  wall: { masonry: 'masonry', infill: 'nonStructural', partition: 'nonStructural' },
  slab: { hollowCore: 'precast', postTensioned: 'prestressed', composite: 'composite', pending: 'pending' },
  beam: { postTensioned: 'prestressed' },
  column: { composite: 'composite' },
};

export function routeOf(kind: string, typology: string | undefined): SheetRoute {
  return (typology !== undefined ? ROUTES[kind]?.[typology] : undefined) ?? 'rc';
}

/** A beam typology the slab beside it is no flange of: flat (the slab is its own depth), below the slab, or a foundation, tie, strap or ring beam. */
export const flangeless = (typology: string | undefined): boolean =>
  ['flat', 'below', 'foundation', 'tie', 'strap', 'boundary'].includes(typology ?? '');
