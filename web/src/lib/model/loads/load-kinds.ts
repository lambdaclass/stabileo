import type { QuickKind } from './quick-load';

/** The kinds the detailed card (`ProWriteLoadCard`) writes. */
export type DetailedKind = 'nodal' | 'displacement' | 'distributed' | 'point' | 'thermal' | 'strain' | 'prestress' | 'surface' | 'hydro' | 'shellPoint' | 'thermalQuad' | 'selfWeight';
export type LoadGlyph = QuickKind | 'varying' | 'moment' | 'displacement' | 'thermal' | 'strain' | 'prestress' | 'hydro' | 'shellPoint' | 'thermalQuad' | 'selfWeight';

/** What the simple card does not write itself, each with the detailed card's kind that does. */
export const MORE_LOAD_KINDS: ReadonlyArray<{ glyph: LoadGlyph; opens: DetailedKind; label: string }> = [
  { glyph: 'varying', opens: 'distributed', label: 'quickLoad.kind.varying' },
  { glyph: 'moment', opens: 'nodal', label: 'quickLoad.kind.moment' },
  { glyph: 'thermal', opens: 'thermal', label: 'writeLoad.kind.thermal' },
  { glyph: 'selfWeight', opens: 'selfWeight', label: 'writeLoad.kind.selfWeight' },
  { glyph: 'hydro', opens: 'hydro', label: 'writeLoad.kind.hydro' },
  { glyph: 'displacement', opens: 'displacement', label: 'writeLoad.kind.displacement' },
  { glyph: 'prestress', opens: 'prestress', label: 'writeLoad.kind.prestress' },
  { glyph: 'strain', opens: 'strain', label: 'writeLoad.kind.strain' },
  { glyph: 'shellPoint', opens: 'shellPoint', label: 'writeLoad.kind.shellPoint' },
  { glyph: 'thermalQuad', opens: 'thermalQuad', label: 'writeLoad.kind.thermalQuad' },
];

/** The detailed card's kind with every option of a quick one. */
export const DETAILED_OF: Record<QuickKind, DetailedKind> = { uniform: 'distributed', point: 'point', node: 'nodal', area: 'surface' };
