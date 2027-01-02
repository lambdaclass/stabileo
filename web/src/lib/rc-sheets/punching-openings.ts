import { criticalGeometry, type Side } from '../engine/detailing/punching-moment';
import { sidesOutside, type PlanPoint } from '../engine/detailing/punching-cut';
import { cuttingOpenings, withinReach, type SlabOpening } from '../engine/detailing/slab-openings';
import { ec2SetOf } from './ec2/basis';
import { check, type SheetCode } from './types';
import { withCriterion } from './criteria';
import { aci08SetOf } from './aci318-08/basis';
import type { Fmt } from './format';
import type { PunchingContext, PunchingDemand, PunchingFigure, PunchingRow } from './punching-row';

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

const QUARTER = 24;
/** The sides of a control perimeter with rounded corners, run out to the slab's edges. */
function roundedSides(b: number, h: number, off: number, open: PunchingFigure['open'] = {}): Side[] {
  const x = { n: -(open.nx ?? b / 2), p: open.px ?? b / 2 }, y = { n: -(open.ny ?? h / 2), p: open.py ?? h / 2 }, sides: Side[] = [];
  const line = (x0: number, y0: number, x1: number, y1: number) => sides.push({ x0, y0, x1, y1 });
  if (open.ny === undefined) line(x.n, -h / 2 - off, x.p, -h / 2 - off);
  if (open.py === undefined) line(x.n, h / 2 + off, x.p, h / 2 + off);
  if (open.nx === undefined) line(-b / 2 - off, y.n, -b / 2 - off, y.p);
  if (open.px === undefined) line(b / 2 + off, y.n, b / 2 + off, y.p);
  for (const [i, j] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
    if (open[i > 0 ? 'px' : 'nx'] !== undefined || open[j > 0 ? 'py' : 'ny'] !== undefined) continue;
    const at = (k: number) => { const a = (k / QUARTER) * (Math.PI / 2); return [i * (b / 2 + off * Math.cos(a)), j * (h / 2 + off * Math.sin(a))] as const; };
    for (let k = 0; k < QUARTER; k++) line(...at(k), ...at(k + 1));
  }
  return sides;
}

const lengthOf = (sides: readonly Side[]) => sides.reduce((s, k) => s + Math.hypot(k.x1 - k.x0, k.y1 - k.y0), 0);
const lostShare = (sides: readonly Side[], openings: ReadonlyArray<readonly PlanPoint[]>) => { const all = lengthOf(sides); return all > 0 ? 1 - lengthOf(sidesOutside(sides, openings)) / all : 0; };

/** A row's control perimeter as it runs, and what the lines from the column's centre tangent to its openings leave of it. */
function perimeterLeft(figure: PunchingFigure, openings: readonly SlabOpening[]): { share: number; left: Side[] } {
  const { b, h, offset, open, position } = figure, cutting = cuttingOpenings(openings, open ?? {}, b, h, offset);
  const sides = figure.rounded ? roundedSides(b, h, offset, open) : criticalGeometry(b, h, 2 * offset, position, 'x', open).sides;
  return { share: lostShare(sides, cutting), left: sidesOutside(sides, cutting) };
}

/** The same share of the perimeter closed all round, an opening the joint stands on counted as any other. */
function closedShare(figure: PunchingFigure, openings: readonly SlabOpening[]): number {
  const { b, h, offset } = figure;
  return lostShare(figure.rounded ? roundedSides(b, h, offset) : criticalGeometry(b, h, 2 * offset, 'interior').sides, openings.map((k) => k.outline));
}

/** A joint with only the openings its code takes off the perimeter. */
export function nearOpenings(d: PunchingDemand, code: SheetCode, c: Pick<PunchingContext, 'cover' | 'topBarDia'>): PunchingDemand {
  const { reach, strips } = openingReach(code, d.thickness, d.thickness - c.cover - c.topBarDia / 1000), joint = withinReach(d.joint, reach, strips);
  return joint === d.joint ? d : { ...d, joint };
}

/**
 * A punching row with the openings near its column taken off its control perimeter. Where the code's
 * stress is not the sheets' own statics of what is left, it grows by bo / (bo·(1 − share)), the
 * larger of the shares of the perimeter as it runs and closed all round.
 */
function withOpeningLine(row: PunchingRow, code: SheetCode, openings: readonly SlabOpening[] | undefined): PunchingRow {
  if (!row.figure || row.status === 'none' || !openings?.length) return row;
  const { reach, clause } = openingReach(code, row.demand.thickness, row.figure.d), statics = byStatics(code);
  const cut = perimeterLeft(row.figure, openings), share = statics ? cut.share : Math.max(cut.share, closedShare(row.figure, openings));
  if (!(share > 1e-9)) return row;
  const left = 1 - share, utilization = statics ? row.utilization : left > 1e-6 ? row.utilization / left : Infinity;
  const ok = utilization <= 1 + 1e-9;
  const line = check('rcSheets.v.punchingOpening', ok, { clause, demand: `bo,eff = ${(row.figure.bo * left).toFixed(3)} m (${Math.round(share * 100)} %)`, capacity: `bo = ${row.figure.bo.toFixed(3)} m`, ratio: utilization });
  return { ...row, utilization, verifications: [...row.verifications, line], status: ok ? row.status : 'fail', figure: { ...row.figure, opening: { share, reach, left: cut.left, outlines: openings.map((k) => k.outline) } } };
}

/** A code's punching check of a joint with its slab's openings; the row keeps the joint with all of them, as one of another thickness reaches others. */
export function punchingRowOf(rules: { punchingRow: (d: PunchingDemand, c: PunchingContext, fmt: Fmt) => PunchingRow }, code: SheetCode, d: PunchingDemand, c: PunchingContext, fmt: Fmt): PunchingRow {
  const near = nearOpenings(d, code, c);
  return withOpeningLine({ ...rules.punchingRow(near, c, fmt), demand: d }, code, near.joint.openings);
}
