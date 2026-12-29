import type { SheetRules } from '../codes';
import { beamRow } from './beam';
import { beamLine, NBR6118_LINE } from './line';
import { columnRow } from './column';
import { slabRow } from './slab';
import { wallRow } from './wall';
import { punchingRow } from './punching';
import { uncoveredFootingRow } from '../footing-row';
import { NBR_BENDS } from './basis';
import type { SlabPlanCode } from '../slab-plan';
import { withCriterion } from '../criteria';

/** 20.1 and 18.3.2.4 (2014): top bars over supports to ℓ/4 past the face as the sheets' other codes read the envelope, a criterion; bottom bars ℓb,nec into the support, 10·Ø at least. */
const nbrSlabPlan: SlabPlanCode = {
  line: NBR6118_LINE,
  topReach: { interior: 0.3, end: 0.25, middle: 0.3 },
  bendAt: { oneWay: 0.2, twoWay: 0.2 },
  bottomEmbed: (dia) => Math.max(0.1, 10 * dia / 1000),
  clause: { topReach: withCriterion('20.1'), cantilever: '18.3.2.4', bottomEmbed: '18.3.2.4.1', development: '9.4.2.4, 9.5.2' },
};

export { NBR6118_LINE } from './line';

export const nbr6118Rules: SheetRules = { beamRow, beamLine, columnRow, slabRow, wallRow, punchingRow, footingRow: uncoveredFootingRow, slabPlan: nbrSlabPlan, seismic: false, bends: NBR_BENDS };
