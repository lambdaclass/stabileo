import { withinReach, type SlabOpening } from '../engine/detailing/slab-openings';
import { asWideAsLong, closedShare, perimeterLeft } from './opening-cut';
import { ec2SetOf } from './ec2/basis';
import { check, type SheetCode } from './types';
import { withCriterion } from './criteria';
import { aci08SetOf } from './aci318-08/basis';
import type { Fmt } from './format';
import type { PunchingContext, PunchingDemand, PunchingRow } from './punching-row';

/**
 * How near a column an opening has to be to take part of its control perimeter, and the clause:
 * ACI 318-19 and CIRSOC 201-2025 §22.6.4.3, within 4h of the column face; ACI 318-08 §11.11.6 and
 * the codes that follow it, within 10h or in the column strips; EN 1992-1-1 and BS EN 1992-1-1
 * §6.4.2(3), within 6d of the loaded area; TS 500 states none, and the sheets take ACI's as a criterion.
 */
export function openingReach(code: SheetCode, h: number, d: number): { reach: number; clause: string; strips?: true } {
  if (ec2SetOf(code)) return { reach: 6 * d, clause: '§6.4.2(3)' };
  if (code === 'ts500-2000') return { reach: 4 * h, clause: withCriterion('ACI 318-19 §22.6.4.3') };
  if (code === 'is456-2000') return { reach: 10 * h, clause: '31.6.1.2', strips: true };
  if (code === 'nbr6118-2023') return { reach: 8 * d, clause: '19.5.2.6' };
  const old = aci08SetOf(code);
  if (old) return { reach: 10 * h, clause: old.ref('11.11.6'), strips: true };
  return { reach: 4 * h, clause: '§22.6.4.3' };
}

/** The codes whose check takes the stress from the section the openings leave, its own centroid and polar moment with it. */
const byStatics = (code: SheetCode) => !(ec2SetOf(code) || code === 'ts500-2000' || code === 'nbr6118-2023');

/** The codes that take an opening longer towards the column than across as √(l1·l2) wide: EN 1992-1-1 Fig. 6.14 and its annexes, and NBR 6118. */
const widensLongOnes = (code: SheetCode) => !!ec2SetOf(code) || code === 'nbr6118-2023';

/** A joint with only the openings its code takes off the perimeter. */
export function nearOpenings(d: PunchingDemand, code: SheetCode, c: Pick<PunchingContext, 'cover' | 'topBarDia'>): PunchingDemand {
  const { reach, strips } = openingReach(code, d.thickness, d.thickness - c.cover - c.topBarDia / 1000), joint = withinReach(d.joint, reach, strips);
  return joint === d.joint ? d : { ...d, joint };
}

/** A punching row with the line that says what the openings near its column take off its control perimeter, which its check already counts. */
function withOpeningLine(row: PunchingRow, code: SheetCode, fmt: Fmt, openings: readonly SlabOpening[] | undefined, drawn = openings): PunchingRow {
  if (!row.figure || row.status === 'none' || !openings?.length) return row;
  const { reach, clause } = openingReach(code, row.demand.thickness, row.figure.d), cut = perimeterLeft(row.figure, openings);
  const share = byStatics(code) ? cut.share : Math.max(cut.share, closedShare(row.figure, openings));
  if (!(share > 1e-9)) return row;
  const line = check('rcSheets.v.punchingOpening', row.utilization <= 1 + 1e-9, { clause, demand: `bo,eff = ${fmt(row.figure.bo * (1 - share), 3)} m (${Math.round(share * 100)} %)`, capacity: `bo = ${fmt(row.figure.bo, 3)} m`, ratio: row.utilization });
  return { ...row, verifications: [...row.verifications, line], figure: { ...row.figure, opening: { share, reach, left: cut.left, outlines: (drawn ?? []).map((k) => k.outline) } } };
}

/** A code's punching check of a joint with its slab's openings; the row keeps the joint with all of them, as one of another thickness reaches others. */
export function punchingRowOf(rules: { punchingRow: (d: PunchingDemand, c: PunchingContext, fmt: Fmt) => PunchingRow }, code: SheetCode, d: PunchingDemand, c: PunchingContext, fmt: Fmt): PunchingRow {
  const near = nearOpenings(d, code, c), { openings, b, h } = near.joint, depth = d.thickness - c.cover - c.topBarDia / 1000;
  const taken = openings && depth > 0 && widensLongOnes(code) ? { ...near, joint: { ...near.joint, openings: asWideAsLong(openings, b, h, 2 * depth) } } : near;
  return withOpeningLine({ ...rules.punchingRow(taken, c, fmt), demand: d }, code, fmt, taken.joint.openings, openings);
}
