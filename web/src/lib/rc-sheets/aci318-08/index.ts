import type { SheetRules } from '../codes';
import { ACI_BENDS } from '../bars';
import { uncoveredFootingRow } from '../footing-row';
import { ACI_SLAB_PLAN } from '../slab-plan';
import { BNBC_SET, DS60_SET, E060_SET, NSR10_SET, NTC23_SET, SNI2847_SET, type Aci08Set } from './basis';
import { beamRowFor } from './beam';
import { columnRowForSet } from './column';
import { lineCodeOf, lineFor } from './line';
import { punchingRowForSet } from './punching';
import { slabRowForSet } from './slab';
import { wallRowForSet } from './wall';

const rulesOf = (set: Aci08Set): SheetRules => ({
  beamRow: beamRowFor(set), beamLine: lineFor(set), columnRow: columnRowForSet(set), slabRow: slabRowForSet(set), wallRow: wallRowForSet(set), punchingRow: punchingRowForSet(set),
  footingRow: uncoveredFootingRow,
  slabPlan: {
    ...ACI_SLAB_PLAN, line: lineCodeOf(set),
    clause: { topReach: set.ref('13.3.8.1'), cantilever: set.ref('12.12'), bottomEmbed: set.ref('13.3.3'), development: set.ref('12.2, 12.5, 12.15'), corners: set.ref('13.3.6'), integrity: set.ref('13.3.8.5') },
  },
  seismic: set.id === 'e060',
  bends: { ...ACI_BENDS, clause: set.ref('7.1, 7.2') },
});

export const nsr10Rules = rulesOf(NSR10_SET);
export const ds60Rules = rulesOf(DS60_SET);
export const e060Rules = rulesOf(E060_SET);
export const ntc23Rules = rulesOf(NTC23_SET);
export const bnbcRules = rulesOf(BNBC_SET);
export const sni2847Rules = rulesOf(SNI2847_SET);
