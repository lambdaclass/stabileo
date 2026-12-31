import { developmentSqrtFc } from '../../codes/cirsoc201/anchorage';
import type { Materials } from '../types';

/** How hooked bars stand where they end, m: centre to centre of each other, and the concrete beside them, normal to the hooks' plane; `core`, inside a column's core. */
export interface HookSite { pitch: number; side: number; core?: boolean; /** The concrete behind the tail. */ behind?: number }

/** No. 11, the thickest bar Table 25.4.3.2 eases. */
const EASED = 36;
const WORST: HookSite = { pitch: 0, side: 0 };

/** ψr of Table 25.4.3.2 by the bars' spacing: ties along the hook are not read, so closer bars take 1.6. */
export const hookConfinement = (dia: number, site: HookSite): number => (dia <= EASED && site.pitch >= (6 * dia) / 1000 - 1e-9 ? 1 : 1.6);

/** ψo of Table 25.4.3.2. */
export const hookLocation = (dia: number, site: HookSite): number =>
  (dia <= EASED && ((!!site.core && site.side >= 0.065 - 1e-9) || site.side >= (6 * dia) / 1000 - 1e-9) ? 1 : 1.25);

/** ldh of ACI 318-19 §25.4.3.1, m: fy·ψr·ψo·ψc/(23·√f'c)·db^1.5, 8·db and 150 mm at least; the table's worst case where the site is not known. */
export function aciHook(mat: Materials, dia: number, site: HookSite = WORST): number {
  const strength = mat.fc < 42 ? mat.fc / 105 + 0.6 : 1;
  const a = (mat.fy * hookConfinement(dia, site) * hookLocation(dia, site) * strength) / (23 * developmentSqrtFc(mat.fc)) * dia ** 1.5;
  return Math.max(a, 8 * dia, 150) / 1000;
}
