import type { XMaterial, MaterialKind } from '../exchange';
import { INCH_M, KIP_KN } from '../../utils/unit-atoms';

const KSI = KIP_KN / INCH_M ** 2 / 1000;

/** STAAD's built-in materials (Technical Reference, "Built-in material constants"), SI; α per °C. */
export const BUILT_IN: Record<string, XMaterial> = {
  STEEL: { id: 'STEEL', name: 'STEEL', kind: 'steel', e: 29000 * KSI, nu: 0.3, rho: 76.8195, alpha: 6.5e-6 * 1.8 },
  CONCRETE: { id: 'CONCRETE', name: 'CONCRETE', kind: 'concrete', e: 3150 * KSI, nu: 0.17, rho: 23.5616, alpha: 5.5e-6 * 1.8 },
  ALUMINUM: { id: 'ALUMINUM', name: 'ALUMINUM', kind: 'aluminium', e: 10000 * KSI, nu: 0.33, rho: 26.6018, alpha: 12.8e-6 * 1.8 },
};

export function kindOf(type: string | undefined, name: string): MaterialKind {
  const s = `${type ?? ''} ${name}`.toUpperCase();
  if (s.includes('STEEL')) return 'steel';
  if (s.includes('CONCRETE')) return 'concrete';
  if (s.includes('ALUMIN')) return 'aluminium';
  if (s.includes('TIMBER') || s.includes('WOOD')) return 'timber';
  return 'other';
}

/** The material a name in a STAAD constant refers to: one of the file's, else a built-in. */
export function namedMaterial(name: string, defined: ReadonlyMap<string, XMaterial>): XMaterial | null {
  const key = name.toUpperCase();
  return defined.get(key) ?? BUILT_IN[key === 'ALUMINIUM' ? 'ALUMINUM' : key] ?? null;
}
