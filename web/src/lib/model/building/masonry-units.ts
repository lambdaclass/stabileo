/**
 * The masonry a wall is built of, as the analysis takes it: its unit weight from CIRSOC 101-1982
 * Tabla 1 (§6 «Mampostería (sin revoque)», and §1 for the hollow concrete block, whose masonry the
 * table does not list), and its modulus Em = 1200·f'm with f'm of INPRES-CIRSOC 103 Parte III
 * Tabla 2.4 by unit and mortar. A load-bearing wall's shells take it as their material; an infill's
 * and a partition's weight is put on what carries them.
 */
import { modelStore } from '../../store/model.svelte';
import { masonryModuli, masonryStrengths, type MasonryKind, type MasonryUnit, type MortarType } from '../../engine/design/masonry/confined-masonry';

export type MasonryUnitKey = 'solidBrick' | 'hollowCeramic' | 'hollowCeramicLight' | 'hollowConcrete';

export const MASONRY_UNITS: Record<MasonryUnitKey, { gamma: number; design: MasonryUnit }> = {
  solidBrick: { gamma: 14, design: 'solidBrick' },
  hollowCeramic: { gamma: 15, design: 'hollowCeramic' },
  hollowCeramicLight: { gamma: 10, design: 'hollowCeramic' },
  hollowConcrete: { gamma: 16, design: 'hollowConcrete' },
};
export const MASONRY_UNIT_KEYS = Object.keys(MASONRY_UNITS) as MasonryUnitKey[];
export const MORTARS: readonly MortarType[] = ['E', 'I', 'N', 'NA'];
export const MASONRY_KINDS: readonly MasonryKind[] = ['simple', 'armada', 'reforzada'];

/** What a masonry wall is built of; `gamma` overrides the unit's weight, kN/m³. */
export interface WallMasonry { unit: MasonryUnitKey; mortar: MortarType; kind: MasonryKind; gamma?: number }
export const DEFAULT_MASONRY: WallMasonry = { unit: 'solidBrick', mortar: 'I', kind: 'simple' };

export const masonryGamma = (m: WallMasonry) => m.gamma ?? MASONRY_UNITS[m.unit].gamma;

/** Em and f'm of a unit and mortar, MPa. */
export function masonryModulus(m: Pick<WallMasonry, 'unit' | 'mortar'>): { em: number; fm: number } {
  const unit = MASONRY_UNITS[m.unit].design;
  const { fm } = masonryStrengths(unit, m.mortar);
  return { em: masonryModuli(fm, unit).Em, fm };
}

/** The model's material for this masonry, found by its values or added. */
export function masonryMaterialId(m: WallMasonry, name: string): number {
  const { em } = masonryModulus(m), rho = masonryGamma(m);
  const same = [...modelStore.materials.values()].find((x) => Math.abs(x.e - em) < 1e-6 && Math.abs(x.rho - rho) < 1e-6 && Math.abs(x.nu - 0.25) < 1e-9 && !x.fy && !x.fc);
  return same?.id ?? modelStore.addMaterial({ name, e: em, nu: 0.25, rho });
}
