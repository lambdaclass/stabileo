import type { Material } from '../store/model.svelte';
import type { MaterialKind } from './exchange';

/** What a material is, for the programs that ask: declared timber, a concrete strength, else told by its modulus and weight. */
export function kindOfMaterial(m: Pick<Material, 'e' | 'rho' | 'fc' | 'timber' | 'name'>): MaterialKind {
  if (m.timber) return 'timber';
  if (m.fc) return 'concrete';
  if (m.e >= 150_000) return 'steel';
  if (m.e >= 60_000 && m.e <= 80_000 && m.rho > 20 && m.rho < 30) return 'aluminium';
  if (m.e >= 15_000 && m.e < 60_000 && m.rho > 18) return 'concrete';
  if (m.e < 20_000 && m.rho < 10) return 'timber';
  return 'other';
}
