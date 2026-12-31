import { deriveHookedDevelopment } from '../cirsoc201/anchorage';
import { yieldReach } from './beam';

const SIDE = 0.06, BEHIND = 0.05;

/** What a bar hooked in a column needs from the face it enters by, m: ldh of the edition of CIRSOC 201 the code names, 2005, eased by the side cover of its 12.5.3, from where the bar stops yielding (2.2.9.1, 2.2.9.4). */
export const hookNeed103 = (mat: { fc: number; fy: number }, dia: number, depth: number, site?: { side: number; behind?: number }): number =>
  deriveHookedDevelopment({ diameterMm: dia, fy: mat.fy, fc: mat.fc, covered: !!site && site.side >= SIDE - 1e-9 && (site.behind ?? 0) >= BEHIND - 1e-9, edition: '2025' }).ldhM + yieldReach(depth, dia);
