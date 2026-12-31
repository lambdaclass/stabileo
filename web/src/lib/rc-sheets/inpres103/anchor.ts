import { yieldReach } from '../../codes/inpres103/beam';
import { deriveHookedDevelopment } from '../../codes/cirsoc201/anchorage';
import type { HookSite } from '../aci318-19/hook';
import { COLUMN_BAR, postAcross } from '../beam-line';
import type { BeamContext, BeamDemand } from '../beam-row';
import { extentOf } from '../support-end';
import type { Materials } from '../types';

const SIDE = 0.06, BEHIND = 0.05;

/** What a bar hooked in a column needs from the face it enters by, m: ldh of the edition of CIRSOC 201 the code names, 2005, eased by the side cover of its 12.5.3, from where the bar stops yielding (2.2.9.1, 2.2.9.4). */
export const hookNeed103 = (mat: Pick<Materials, 'fc' | 'fy'>, dia: number, depth: number, site?: Pick<HookSite, 'side' | 'behind'>): number =>
  deriveHookedDevelopment({ diameterMm: dia, fy: mat.fy, fc: mat.fc, covered: !!site && site.side >= SIDE - 1e-9 && (site.behind ?? 0) >= BEHIND - 1e-9, edition: '2025' }).ldhM + yieldReach(depth, dia);

/** Whether a bar hooks inside the columns a beam's line ends at. */
export function anchors103(d: Pick<BeamDemand, 'b' | 'ends' | 'line' | 'posts'>, c: Pick<BeamContext, 'mat' | 'cover' | 'stirrupDia'>, dia: number): boolean {
  const last = { start: (d.line?.index ?? 0) === 0, end: (d.line?.index ?? 0) === (d.line?.spans ?? 1) - 1 };
  return (['start', 'end'] as const).every((k) => {
    const e = d.ends?.[k], post = d.posts?.[k];
    if (!last[k] || e?.kind !== 'column' || e.wall || !(extentOf(e) > 0)) return true;
    const depth = extentOf(e), clear = c.cover + c.stirrupDia / 1000, behind = clear + COLUMN_BAR;
    return hookNeed103(c.mat, dia, depth, { side: clear + (post ? (postAcross(post, depth) - d.b) / 2 : 0), behind }) <= depth - behind + 1e-6;
  });
}
