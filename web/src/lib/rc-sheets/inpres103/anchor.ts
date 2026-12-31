import { hookNeed103 } from '../../codes/inpres103/anchorage';
import type { BeamContext, BeamDemand } from '../beam-row';
import { extentOf } from '../support-end';
import { COLUMN_BAR, postAcross } from '../support-post';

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
