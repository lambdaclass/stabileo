import { ribbedProperties, type RibbedGeometry } from '../../engine/design/slabs/ribbed';
import { CONCRETE_UNIT_WEIGHT, hollowCore } from './slab-catalogue';

export interface Ribs {
  h: number; c: number; spacing: number; rib: number;
  /** How far the slab is solid past the faces of the beams and walls it rests on, m (`solid-strips.ts`); absent or zero, its ribs reach them. */
  solid?: number;
}
export const DEFAULT_RIBS: Ribs = { h: 0.3, c: 0.05, spacing: 0.6, rib: 0.12 };
const MIN_RIBBED_DEPTH = 0.15;
/** A waffle is solid over its columns, a sixth of the span to each side of them (`seatDropPanels`). */
const SOLID_HEADS = 1 / 9;

/** The ribs of a slab drawn at `thickness`, its total depth, when nothing else is said of them. */
export const drawnRibs = (thickness: number): Ribs => ({ ...DEFAULT_RIBS, h: Math.max(thickness, MIN_RIBBED_DEPTH) });

/** The rib geometry of a typology: one-way joists, a two-way waffle; null for any other slab. */
export function ribbedGeometry(typology: string | undefined, r: Ribs): RibbedGeometry | null {
  if (typology !== 'joist' && typology !== 'waffle') return null;
  return { h: r.h, c: r.c, spacingX: r.spacing, ...(typology === 'waffle' ? { spacingY: r.spacing } : {}), ribBottom: r.rib, filler: typology === 'waffle' ? 'removable' : 'permanent' };
}

/** What a slab on columns of a typology drawn at `thickness` weighs, kN/m²; a composite deck is not read. */
export function drawnSlabWeight(typology: string | undefined, thickness: number): number {
  const ribs = drawnRibs(thickness), g = ribbedGeometry(typology, ribs);
  if (g) {
    const q = ribbedProperties(g).selfWeight;
    return typology === 'waffle' ? q + SOLID_HEADS * (CONCRETE_UNIT_WEIGHT * ribs.h - q) : q;
  }
  return typology === 'hollowCore' ? hollowCore(thickness).weight : CONCRETE_UNIT_WEIGHT * thickness;
}
