import type { SheetRules } from '../codes';
import { beamRow } from './beam';
import { beamLine, IS456_LINE } from './line';
import { columnRow } from './column';
import { slabRow } from './slab';
import { wallRow } from './wall';
import { punchingRow } from './punching';
import { uncoveredFootingRow } from '../footing-row';
import { IS456_BENDS } from './basis';
import type { SlabPlanCode } from '../slab-plan';
import { withCriterion } from '../criteria';

/** Annex D-1.5 and D-1.7 reach top bars 0.15·ℓ with half of them to 0.3·ℓ: the sheets run them all to 0.3·ℓ. A third of the bottom bars enters the support Ld/3 (26.2.3.3(a)), which is under 20·Ø up to M20 with Fe 500. */
const is456SlabPlan: SlabPlanCode = {
  line: IS456_LINE,
  topReach: { interior: 0.3, end: 0.3, middle: 0.3 },
  bendAt: { oneWay: 0.2, twoWay: 0.2 },
  bottomEmbed: (dia) => Math.max(0.15, 20 * dia / 1000),
  clause: { topReach: withCriterion('D-1.5, D-1.7'), cantilever: '26.2.3.1', bottomEmbed: '26.2.3.3(a)', development: '26.2.1, 26.2.5.1' },
};

export { IS456_LINE } from './line';

export const is456Rules: SheetRules = { beamRow, beamLine, columnRow, slabRow, wallRow, punchingRow, footingRow: uncoveredFootingRow, slabPlan: is456SlabPlan, seismic: false, torsionBends: true, bends: IS456_BENDS };
