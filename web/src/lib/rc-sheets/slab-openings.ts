import { SLAB_FACES, type SlabFace, type SlabOpeningBars, type SlabRow } from './slab-row';
import { withCriterion } from './criteria';
import { aci08SetOf } from './aci318-08/basis';
import type { SheetCode } from './types';

const ACI_LIKE = new Set<SheetCode>(['aci318-19', 'cirsoc201-2025']);

/**
 * The bars round a slab's openings. ACI 318-19 and CIRSOC 201-2025 §8.5.4.1 keep a two-way panel's
 * steel whole when an opening cuts it: what the opening interrupts is placed beside it, half on
 * each side. The sheets do that for every face and way that has bars, in any panel: each X bar the
 * opening's width across Y cuts and each Y bar its width across X, the same diameter, running past
 * the opening by the level's development of that bar (`anchorage`). EN 1992-1-1 and TS 500 state no
 * such rule, and the sheets keep it as a criterion.
 */
export function slabOpeningBars(row: SlabRow, code: SheetCode, ld: (dia: number, top: boolean) => number): SlabOpeningBars[] {
  const holes = row.demand.openings ?? [];
  const clause = ACI_LIKE.has(code) ? '§8.5.4.1' : aci08SetOf(code)?.ref('13.4.2.1') ?? withCriterion('ACI 318-19 §8.5.4.1');
  return holes.flatMap((hole, opening) => {
    const xs = hole.map((p) => p.x), ys = hole.map((p) => p.y);
    const wx = Math.max(...xs) - Math.min(...xs), wy = Math.max(...ys) - Math.min(...ys);
    return SLAB_FACES.flatMap((face: SlabFace) => {
      const bars = row.adopted[face];
      if (!bars || !(bars.dia > 0) || !(bars.spacing > 0)) return [];
      const alongX = face.endsWith('X');
      const cut = Math.ceil((alongX ? wy : wx) / bars.spacing);
      if (cut < 1) return [];
      const length = (alongX ? wx : wy) + 2 * ld(bars.dia, face.startsWith('top'));
      return [{ opening, face, perSide: Math.ceil(cut / 2), dia: bars.dia, length, clause }];
    });
  });
}
