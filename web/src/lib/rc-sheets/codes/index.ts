/**
 * The code a sheet is designed to, as the functions that build its rows. Every code builds the same
 * row shapes (`BeamRow`, `ColumnRow`, …), so the workspace, the drawings and the workbook read any of
 * them; what a code does not check is said in its rows, never left out silently.
 */
import { beamRow } from '../beam-row';
import { aciHook } from '../aci318-19/hook';
import { ACI318_19_LINE } from '../aci318-19/line';
import { beamLine, CIRSOC_2025_LINE } from '../beam-line';
import { ACI_COLUMN, CIRSOC_COLUMN, columnRowFor, tensionLap } from '../column-row';
import { ACI_SLAB_ROW, CIRSOC_SLAB_ROW, cirsocSlabDevelopment, slabRow, slabRowFor } from '../slab-row';
import { wallRow } from '../wall-row';
import { punchingRow } from '../punching-row';
import { footingRowFor, type FootingRowFn } from '../footing-row';
import { ACI_ONE_WAY, CIRSOC_ONE_WAY, type FootingAnchorage } from '../footing-design';
import { ACI_SLAB_PLAN, CIRSOC_SLAB_PLAN, type SlabPlanCode } from '../slab-plan';
import { bentBarMandrel, standardHook } from '../../codes/cirsoc201/bar-geometry';
import { compressionLapMm, deriveCompressionDevelopment, deriveHookedDevelopment } from '../../codes/cirsoc201/anchorage';
import { mainBarCoverMm } from '../../codes/cirsoc201/cover';
import { aciDeflection, ec2Deflection, is456Deflection, nbr6118Deflection, ts500Deflection, withBeamDeflection, withSlabDeflection, type DeflectionCode } from '../deflection';
import { ceRules, ec2Rules, ntcCited, ntcRules, ukRules } from '../ec2';
import { ts500Rules } from '../ts500';
import { is456Rules } from '../is456';
import { nbr6118Rules } from '../nbr6118';
import { tcvn5574Rules } from '../tcvn5574';
import { tcvn5574Deflection } from '../tcvn5574/deflection';
import { bnbcRules, ds60Rules, e060Rules, nsr10Rules, ntc23Rules, sni2847Rules } from '../aci318-08';
import { BNBC_SET, DS60_SET, E060_SET, NSR10_SET, NTC23_SET, SNI2847_SET } from '../aci318-08/basis';
import type { SheetCode } from '../types';
import { withCriterion } from '../criteria';
import { ACI_BENDS } from '../bars';
import type { BendRules } from '../shape';
import { MECHANICS } from './members/mechanics';
import { IS456_FLANGE, NBR6118_FLANGE, TCVN5574_FLANGE, TS500_FLANGE, withCodeFlange, type FlangeRule } from '../flange-width';
import { ROUND_CODES, withRound } from '../round';

export interface SheetRules {
  beamRow: typeof beamRow;
  beamLine: typeof beamLine;
  columnRow: ReturnType<typeof columnRowFor>;
  slabRow: typeof slabRow;
  wallRow: typeof wallRow;
  punchingRow: typeof punchingRow;
  footingRow: FootingRowFn;
  /** How a level's slab bars reach past their supports. */
  slabPlan: SlabPlanCode;
  /** Whether the special moment frame provisions are the code's (chapter 18 of ACI 318 and CIRSOC 201). */
  seismic: boolean;
  /** Mandrels and hooks of the bars the sheets bend. */
  bends: BendRules;
  /** Whether beam and column rows check their main bars' cover against CIRSOC 201 Table 20.5.1.3.1. */
  /** The code's cover table, by which the main bars' cover in mm is asked of a bar of `dbMm`. */
  coverTable?: { mainBarMm: (dbMm: number, control: boolean) => number };
  /** The storeys' ΣPc takes the Stabileo criterion's least sway effective-length factor (1 by the chart when absent). */
  swayFloor?: true;
  /** Walls and the columns inside them are designed as one section (`pier-row.ts`): the code's flexure is the general section engine's. */
  piers?: true;
}

/** CIRSOC 201-2025's mandrels and hooks, and for bent-up bars the Stabileo criterion's 9·db, 12·db and 15·db (FIUBA §11.4), which the code does not give. */
export const CIRSOC_BENDS: BendRules = { ...ACI_BENDS, bentMandrel: bentBarMandrel, clause: withCriterion('§25.3.1, §25.3.2') };

/** CIRSOC 201-2025 chapter 25: ld by §25.4.2.4 (ψt = 1, bottom bars), ldh by §25.4.3, ldc by §25.4.9, §25.5.5.1 in compression and a class B tension lap no shorter where a bar is in tension. */
export const CIRSOC_FOOTING_ANCHORAGE: FootingAnchorage = {
  ld: (mat, dia, h, layout) => cirsocSlabDevelopment(mat, dia, false, h, layout).ldM,
  ldh: (mat, dia) => deriveHookedDevelopment({ diameterMm: dia, fy: mat.fy, fc: mat.fc, edition: '2025' }).ldhM,
  hookRise: (dia) => { const k = standardHook(dia, 90, 'longitudinal'); return k.centrelineRadius + k.extension; },
  ldc: (mat, dia) => deriveCompressionDevelopment({ diameterMm: dia, fy: mat.fy, fc: mat.fc, edition: '2025' }).ldcM,
  lap: (mat, dia, tension) => Math.max(tension ? tensionLap(mat, dia) : 0, compressionLapMm(mat.fy, dia, mat.fc) / 1000),
  clause: { straight: '§25.4.2', hooked: '§25.4.3', compression: '§25.4.9' },
};

/** ACI 318-19 chapter 25 as CIRSOC 201-2025 shares it, with ACI's own hooks (§25.4.3) and §25.5.5.1 compression lap (0.071·fy·db, a third longer under 21 MPa). */
export const ACI_FOOTING_ANCHORAGE: FootingAnchorage = {
  ...CIRSOC_FOOTING_ANCHORAGE,
  ldh: aciHook,
  lap: (mat, dia, tension) => Math.max(tension ? tensionLap(mat, dia) : 0, compressionLapMm(mat.fy, dia, mat.fc, 'aci318-19') / 1000),
};

const aciRules: SheetRules = { beamRow, beamLine: (rows, c, a, fmt) => beamLine(rows, c, a, fmt, ACI318_19_LINE), columnRow: columnRowFor(ACI_COLUMN), slabRow: slabRowFor(ACI_SLAB_ROW), wallRow: (d, c, a, fmt) => wallRow(d, c, a, fmt, 'aci318-19'), punchingRow, footingRow: footingRowFor({ ...ACI_ONE_WAY, anchorage: ACI_FOOTING_ANCHORAGE }), slabPlan: ACI_SLAB_PLAN, seismic: true, bends: ACI_BENDS, piers: true };
const cirsocRules: SheetRules = { ...aciRules, wallRow, beamRow: (d, c, a, fmt) => beamRow(d, { ...c, course: true }, a, fmt), beamLine: (rows, c, a, fmt) => beamLine(rows, { ...c, course: true }, a, fmt, CIRSOC_2025_LINE), columnRow: columnRowFor(CIRSOC_COLUMN), slabRow: slabRowFor(CIRSOC_SLAB_ROW), footingRow: footingRowFor({ ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE }), slabPlan: CIRSOC_SLAB_PLAN, bends: CIRSOC_BENDS, coverTable: { mainBarMm: mainBarCoverMm }, swayFloor: true };

/** A code's beam and slab rows with their deflection checked (`deflection.ts`). */
const withDeflection = (r: SheetRules, code: DeflectionCode): SheetRules =>
  ({ ...r, beamRow: withBeamDeflection(r.beamRow as never, code) as typeof beamRow, slabRow: withSlabDeflection(r.slabRow as never, code) as typeof slabRow });

const flanged = (rule: FlangeRule, r: SheetRules): SheetRules => ({ ...r, beamRow: withCodeFlange(rule, r.beamRow) });

const rounded = (code: SheetCode, r: SheetRules): SheetRules => ({ ...r, columnRow: withRound(ROUND_CODES[code], r.columnRow) });

const RULES: Record<SheetCode, SheetRules> = {
  'cirsoc201-2025': rounded('cirsoc201-2025', withDeflection(cirsocRules, aciDeflection(MECHANICS, 'cirsoc'))),
  'aci318-19': rounded('aci318-19', withDeflection(aciRules, aciDeflection(MECHANICS, 'aci'))),
  'en1992-1-1': rounded('en1992-1-1', withDeflection(ec2Rules, ec2Deflection(MECHANICS))),
  'bs-en1992-1-1': rounded('bs-en1992-1-1', withDeflection(ukRules, ec2Deflection(MECHANICS, { ldMaxK: 40 }))),
  'ce2021-concrete': rounded('ce2021-concrete', withDeflection(ceRules, ec2Deflection(MECHANICS))),
  'ntc2018-concrete': ntcCited(rounded('ntc2018-concrete', withDeflection(ntcRules, ec2Deflection(MECHANICS)))),
  'ts500-2000': rounded('ts500-2000', flanged(TS500_FLANGE, withDeflection(ts500Rules, ts500Deflection(MECHANICS)))),
  'is456-2000': rounded('is456-2000', flanged(IS456_FLANGE, withDeflection(is456Rules, is456Deflection(MECHANICS)))),
  'nbr6118-2023': rounded('nbr6118-2023', flanged(NBR6118_FLANGE, withDeflection(nbr6118Rules, nbr6118Deflection(MECHANICS)))),
  'tcvn5574-2018': rounded('tcvn5574-2018', flanged(TCVN5574_FLANGE, withDeflection(tcvn5574Rules, tcvn5574Deflection(MECHANICS)))),
  'nsr10-c-2010': rounded('nsr10-c-2010', withDeflection(nsr10Rules, aciDeflection(MECHANICS, NSR10_SET))),
  'ds60-2011': rounded('ds60-2011', withDeflection(ds60Rules, aciDeflection(MECHANICS, DS60_SET))),
  'e060-2009': rounded('e060-2009', withDeflection(e060Rules, aciDeflection(MECHANICS, E060_SET))),
  'ntc-concreto-2023': rounded('ntc-concreto-2023', withDeflection(ntc23Rules, aciDeflection(MECHANICS, NTC23_SET))),
  'bnbc2020-concrete': rounded('bnbc2020-concrete', withDeflection(bnbcRules, aciDeflection(MECHANICS, BNBC_SET))),
  'sni2847-2019': rounded('sni2847-2019', withDeflection(sni2847Rules, aciDeflection(MECHANICS, SNI2847_SET))),
};

export const rulesFor = (code: SheetCode): SheetRules => RULES[code];
