import type { SheetRules } from '../codes';
import { withCriterion } from '../criteria';
import { uncoveredFootingRow } from '../footing-row';
import type { SlabPlanCode } from '../slab-plan';
import { TCVN_BENDS } from './basis';
import { beamRow } from './beam';
import { columnRow } from './column';
import { beamLine, TCVN5574_LINE } from './line';
import { punchingRow } from './punching';
import { slabRow } from './slab';
import { wallRow } from './wall';

/** The top bars' reach is a criterion; a bottom bar runs 5·Ø into its support, 10 cm at least. */
const slabPlan: SlabPlanCode = {
  line: TCVN5574_LINE,
  topReach: { interior: 0.3, end: 0.25, middle: 0.3 },
  bendAt: { oneWay: 0.2, twoWay: 0.2 },
  bottomEmbed: (dia) => Math.max(0.1, 5 * dia / 1000),
  clause: { topReach: withCriterion(), cantilever: '10.3.5', bottomEmbed: withCriterion('10.3.5'), development: '10.3.5, 10.3.6' },
};

export { TCVN5574_LINE } from './line';

export const tcvn5574Rules: SheetRules = { beamRow, beamLine, columnRow, slabRow, wallRow, punchingRow, footingRow: uncoveredFootingRow, slabPlan, seismic: false, bends: TCVN_BENDS };
