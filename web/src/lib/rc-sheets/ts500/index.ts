import type { SheetRules } from '../codes';
import { beamRow } from './beam';
import { beamLine } from './line';
import { columnRow } from './column';
import { slabRow } from './slab';
import { wallRow } from './wall';
import { punchingRow } from './punching';
import { uncoveredFootingRow } from '../footing-row';
import { TS500_LINE } from './line';
import { TS500_BENDS } from './basis';
import type { SlabPlanCode } from '../slab-plan';
import { withCriterion } from '../criteria';

const ts500SlabPlan: SlabPlanCode = {
  line: TS500_LINE,
  topReach: { interior: 0.25, end: 0.2, middle: 0.25 },
  bendAt: { oneWay: 0.2, twoWay: 0.2 },
  bottomEmbed: (dia) => Math.max(0.15, 10 * dia / 1000),
  clause: { topReach: withCriterion('11.2.3'), cantilever: '9.1.2', bottomEmbed: withCriterion('11.4.1'), development: '9.1, 9.2.5' },
};

export { TS500_LINE } from './line';

export const ts500Rules: SheetRules = { beamRow, beamLine, columnRow, slabRow, wallRow, punchingRow, footingRow: uncoveredFootingRow, slabPlan: ts500SlabPlan, seismic: false, bends: TS500_BENDS };
