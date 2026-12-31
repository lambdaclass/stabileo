/**
 * A wall's bars laid out for its drawings, as its code details them: the vertical bars of each
 * curtain and the boundary bars at the ends, the horizontal bars along it, how the horizontals end
 * at the edges, ties around boundary zones dense enough to need them, and cross ties between the
 * curtains where the code asks for them.
 *
 * ACI 318-19 and CIRSOC 201-2025: two curtains close each edge with U-bars of the horizontals'
 * size and spacing lapped over them (§25.5.2; §18.10.6.5(b) under chapter 18), one curtain hooks
 * its horizontals round the end bar (§25.3); bars of a zone with ρ > 1 % are tied (§11.7.4.1,
 * spacing §25.7.2.1). EN 1992-1-1: the same edge U-bars lapped as 8.7.3 asks, links round a zone
 * with As > 0.02·Ac (9.6.4(1), spacing 9.5.3(3)) and at least four links per m² between the two
 * curtains (9.6.4(2)). TS 500: the edge U-bars lapped as 9.3 asks.
 */
import { ec2SetOf } from './ec2/basis';
import { tieLimits } from './ec2/rules';
import { ntcClause } from './ec2/ntc-clauses';
import { t as translate } from '../i18n';
import { aci08SetOf } from './aci318-08/basis';
import { tieDiaFor as is456TieDia } from './is456/column-design';
import { tieDiaFor as nbrTieDia } from './nbr6118/column-design';
import { tieDiaFor as tcvnTieDia } from './tcvn5574/column-design';
import { tieDiaFor as ts500TieDia } from './ts500/column-design';
import { wallCurtainLayout } from './wall-curtain-layout';
import { wallVerticalBars } from './wall-member';
import { barArea, roundDown } from './bars';
import { ACI_COLUMN, CIRSOC_COLUMN, tieSpacingLimit } from './column-row';
import type { WallRow } from './wall-row';
import { allowedTie, check, type CheckLine, type SheetCode } from './types';
import { lapRiseAt } from './inpres103/laps';
import { inPierColumn, type WallPier } from './pier-row';
import type { P } from './piers';

export interface WallDetailNote { key: string; clause: string; params?: Record<string, string | number> }

export interface WallDetail {
  length: number; thickness: number; cover: number;
  /** x from the left end, y across from the first face, m; `boundary` for the extra bars at the ends. */
  verticals: Array<{ x: number; y: number; dia: number; boundary: boolean; /** m from the floor to where it is spliced, where the code spreads the splices. */ rise?: number }>;
  horizontals: { dia: number; spacing: number; y: number[] };
  ends: { kind: 'ubar' | 'hook'; dia: number; spacing: number; lap: number; clause: string };
  /** The zone from each end to past its last boundary bar, its ratio, and its ties when it needs them. */
  boundary: { length: number; rho: number; ties: { dia: number; spacing: number; clause: string; legs?: number } | null; special?: boolean } | null;
  crossTies: { along: number; up: number; dia: number; clause: string } | null;
  /** The ties across the curtains that hold each splice out of the edges' ties: their diameter, mm, and where they stand, m along the wall and up it. */
  lapTies?: { dia: number; at: Array<[number, number]> };
  /** The columns of its pier inside it, in the same axes: their bars stand for the wall's there. */
  columns: WallPier['columns'];
  notes: WallDetailNote[];
}

export const wallCodeFamily = (code: SheetCode): 'aci' | 'ec2' | 'ts500' | 'is456' | 'nbr6118' | 'tcvn5574' | 'aci08' => (aci08SetOf(code) ? 'aci08' : ec2SetOf(code) ? 'ec2' : code === 'ts500-2000' ? 'ts500' : code === 'is456-2000' ? 'is456' : code === 'nbr6118-2023' ? 'nbr6118' : code === 'tcvn5574-2018' ? 'tcvn5574' : 'aci');
/** At most `limit`, on the grid of `step` where `step` fits under it, else on 25 mm: never above the limit. */
const notAbove = (limit: number, step: number) => (step <= limit + 1e-9 ? roundDown(limit, step) : roundDown(limit, 0.025));

export function columnSize(outline: readonly P[]): { b: number; h: number } {
  const [p0, p1, p2] = outline as [P, P, P];
  return { b: Math.hypot(p1.x - p0.x, p1.y - p0.y), h: Math.hypot(p2.x - p1.x, p2.y - p1.y) };
}

export const columnTag = (c: Pick<WallPier['columns'][number], 'name' | 'outline'>): string => {
  const { b, h } = columnSize(c.outline);
  return `${c.name} ${Math.round(b * 100)}×${Math.round(h * 100)}`;
};

export function wallUBarX(detail: WallDetail, end: number, along: number): number {
  const fromFace = detail.cover + detail.ends.dia / 2000 + along;
  return end === 0 ? fromFace : detail.length - fromFace;
}

export class WallTieUnavailable extends RangeError {
  constructor(readonly minimum: number) {
    super(`${translate('rcSheets.v.tieList')} (≥ Ø${minimum})`);
  }
}

export const wallTieRule = (code: SheetCode) => aci08SetOf(code)?.tieDia ?? (code === 'is456-2000' ? is456TieDia : code === 'nbr6118-2023' ? nbrTieDia : code === 'ts500-2000' ? ts500TieDia : code === 'tcvn5574-2018' ? tcvnTieDia : code === 'aci318-19' ? ACI_COLUMN.tieDia : CIRSOC_COLUMN.tieDia);

/** The failing line a row reports when its detail asks for a tie the project's list does not have; null when every tie it draws is listed. */
export function wallTieListCheck(row: WallRow, code: SheetCode): CheckLine | null {
  try {
    wallDetail(row, code);
    return null;
  } catch (error) {
    if (!(error instanceof WallTieUnavailable)) throw error;
    return check('rcSheets.v.tieList', false, { clause: wallCodeFamily(code) === 'ec2' ? '9.6.4' : wallCodeFamily(code) === 'is456' ? '26.5.3.2(c)(2)' : wallCodeFamily(code) === 'nbr6118' ? '18.4.3' : wallCodeFamily(code) === 'ts500' ? '12.3' : wallCodeFamily(code) === 'tcvn5574' ? '10.3.4' : aci08SetOf(code)?.ref('7.10.5.1') ?? '§25.7.2.2', demand: `≥ Ø${error.minimum}` });
  }
}

export function wallDetail(row: WallRow, code: SheetCode): WallDetail {
  const old = aci08SetOf(code), aciLike = !!old || wallCodeFamily(code) === 'aci', cite = (now: string, before: string) => old?.ref(before) ?? now;
  const fam = wallCodeFamily(code), eu = (c: string) => (code === 'ntc2018-concrete' ? ntcClause(c) : c);
  const pick = (minimum: number) => {
    const dia = allowedTie(row, minimum);
    if (dia === null) throw new WallTieUnavailable(minimum);
    return dia;
  };
  const tieFor = (bar: number) => pick(wallTieRule(code)(bar));
  const a = row.adopted, L = row.length, t = row.thickness, cover = row.cover;
  const bars = wallVerticalBars(L, t, cover, a);
  const curtains = a.curtains === 2 ? 2 : 1;
  const riseAt = row.laps ? lapRiseAt(row) : null;
  const verticals = bars.map((b) => ({ x: b.x + L / 2, y: b.y + t / 2, dia: b.boundary ? a.boundary!.diameter : a.vertical.diameter, boundary: !!b.boundary, ...(riseAt ? { rise: riseAt(b.x) } : {}) }))
    .filter((v) => !inPierColumn(row.pier, v.x, v.y));
  const hy = wallCurtainLayout(t, cover, a).fromFace;
  const notes: WallDetailNote[] = [];

  const seis = row.seismic, by103 = seis?.basis103;
  const lapClause = by103 ? by103.ends : fam === 'aci' ? (seis?.anchorEnds ? '§25.5.2, §18.10.6.5(b)' : '§25.5.2') : fam === 'ec2' ? eu('8.7.3') : fam === 'is456' ? '26.2.5.1' : fam === 'nbr6118' ? '9.5.2' : fam === 'tcvn5574' ? '10.3.6' : cite('9.2.5', '12.15');
  const ends: WallDetail['ends'] = curtains === 2
    ? { kind: 'ubar', dia: a.horizontal.diameter, spacing: a.horizontal.spacing, lap: row.hLap, clause: lapClause }
    : { kind: 'hook', dia: a.horizontal.diameter, spacing: a.horizontal.spacing, lap: 0, clause: by103 ? by103.ends : fam === 'aci' ? (seis?.anchorEnds ? '§25.3, §18.10.6.5(b)' : '§25.3') : fam === 'ec2' ? eu('8.5') : fam === 'is456' ? '26.2.2.1' : fam === 'nbr6118' ? '9.4.2.3' : fam === 'tcvn5574' ? '10.3.5' : cite('', '12.5') };
  notes.push(ends.kind === 'ubar'
    ? { key: 'rcSheets.wallFig.n.ubar', clause: ends.clause, params: { dia: ends.dia, s: Math.round(ends.spacing * 1000) / 10, lap: Math.round(ends.lap * 100) } }
    : { key: 'rcSheets.wallFig.n.hook', clause: ends.clause });

  let boundary: WallDetail['boundary'] = null;
  const ext = verticals.filter((v) => v.boundary && v.x < L / 2);
  if (seis?.hoops && seis.boundaryLength > 0) {
    const zone = seis.boundaryLength;
    const inZone = verticals.filter((v) => v.x <= zone + 1e-9);
    const rho = inZone.reduce((s, v) => s + barArea(v.dia), 0) * 1e-4 / (zone * t);
    const h = seis.hoops;
    const minimum = wallTieRule(code)(Math.max(a.vertical.diameter, a.boundary?.diameter ?? 0));
    if (fam === 'aci' && h.dia < minimum) throw new WallTieUnavailable(minimum);
    boundary = { length: zone, rho, special: seis.special, ties: { dia: h.dia, spacing: h.spacing, clause: h.clause, legs: h.legsAcross } };
    if (by103) notes.push({
      key: seis.special ? 'rcSheets.wallFig.n.special21' : 'rcSheets.wallFig.n.edgeTies21', clause: h.clause,
      params: { l: Math.round(zone * 100), c: Math.round(seis.c * 100), tdia: h.dia, ts: Math.round(h.spacing * 1000) / 10, legs: h.legsAcross },
    });
    else if (fam === 'aci08' && !(seis.special && seis.byStress)) notes.push(seis.special
      ? { key: 'rcSheets.wallFig.n.special21', clause: '21.9.7', params: { l: Math.round(zone * 100), c: Math.round(seis.c * 100), tdia: h.dia, ts: Math.round(h.spacing * 1000) / 10, legs: h.legsAcross } }
      : { key: 'rcSheets.wallFig.n.edgeTies21', clause: h.clause, params: { l: Math.round(zone * 100), tdia: h.dia, ts: Math.round(h.spacing * 1000) / 10 } });
    else notes.push(seis.special
      ? { key: 'rcSheets.wallFig.n.special', clause: fam === 'aci08' ? '21.9.7.5, 21.9.7.6' : '§18.10.6.3, §18.10.6.4', params: { l: Math.round(zone * 100), sigma: seis.sigma.toFixed(1), tdia: h.dia, ts: Math.round(h.spacing * 1000) / 10, legs: h.legsAcross } }
      : { key: 'rcSheets.wallFig.n.edgeTies', clause: '§18.10.6.5(a)', params: { l: Math.round(zone * 100), tdia: h.dia, ts: Math.round(h.spacing * 1000) / 10 } });
  } else if (ext.length) {
    const pitch = a.boundary!.pitch ?? Math.max(0.05, 2 * a.boundary!.diameter / 1000);
    const zone = Math.min(L / 2, Math.max(...ext.map((v) => v.x)) + pitch / 2);
    const inZone = verticals.filter((v) => v.x <= zone + 1e-9);
    const rho = inZone.reduce((s, v) => s + barArea(v.dia), 0) * 1e-4 / (zone * t);
    const big = Math.max(...inZone.map((v) => v.dia)), small = Math.min(...inZone.map((v) => v.dia));
    let ties: NonNullable<WallDetail['boundary']>['ties'] = null;
    if (aciLike && rho > 0.01) {
      const dia = tieFor(big);
      ties = { dia, spacing: roundDown(tieSpacingLimit(small, dia, t), 0.025), clause: cite('§11.7.4.1, §25.7.2.1', '14.3.6, 7.10.5') };
    } else if (fam === 'ec2' && rho > 0.02) {
      ties = { dia: pick(Math.max(6, big / 4)), spacing: roundDown(tieLimits(ec2SetOf(code)!, small, t, t).scl, 0.025), clause: eu('9.6.4(1), 9.5.3(3)') };
    }
    boundary = { length: zone, rho, ties };
    notes.push(ties
      ? { key: 'rcSheets.wallFig.n.boundaryTied', clause: ties.clause, params: { n: ext.length, dia: a.boundary!.diameter, rho: (rho * 100).toFixed(2), tdia: ties.dia, ts: Math.round(ties.spacing * 1000) / 10 } }
      : { key: 'rcSheets.wallFig.n.boundary', clause: fam === 'aci' ? '§11.7.4.1' : fam === 'ec2' ? eu('9.6.4(1)') : cite('', '14.3.6'), params: { n: ext.length, dia: a.boundary!.diameter, rho: (rho * 100).toFixed(2) } });
  }

  if (by103) { if (!seis!.special) notes.push({ key: 'rcSheets.wallFig.n.noBoundary21', clause: by103.confinement, params: { c: Math.round(seis!.c * 100) } }); }
  else if (fam === 'aci' && !seis) notes.push({ key: 'rcSheets.wallFig.n.ordinary', clause: '§11.7, §18.10' });
  else if (seis && !seis.hoops && fam === 'aci08' && !seis.byStress) notes.push({ key: 'rcSheets.wallFig.n.noBoundary21', clause: '21.9.7.4', params: { c: Math.round(seis.c * 100) } });
  else if (seis && !seis.hoops) notes.push({ key: 'rcSheets.wallFig.n.noBoundary', clause: fam === 'aci08' ? '21.9.7.5' : '§18.10.6.3', params: { sigma: seis.sigma.toFixed(1) } });

  let crossTies: WallDetail['crossTies'] = null;
  const rhoV = curtains * barArea(a.vertical.diameter) * 1e-4 / (a.vertical.spacing * t);
  if ((fam === 'ec2' || fam === 'ts500') && curtains === 2) {
    const along = notAbove(0.5, a.vertical.spacing), clause = fam === 'ec2' ? eu('9.6.4(2)') : '12.3';
    crossTies = { along, up: notAbove(0.25 / along, a.horizontal.spacing), dia: fam === 'ec2' ? pick(6) : tieFor(a.vertical.diameter), clause };
    notes.push({ key: 'rcSheets.wallFig.n.links', clause, params: { a: Math.round(crossTies.along * 100), u: Math.round(crossTies.up * 100) } });
  } else if (seis?.web && curtains === 2) {
    crossTies = { along: seis.web.along, up: notAbove(seis.web.up, a.horizontal.spacing), dia: seis.web.dia, clause: seis.web.clause };
    notes.push({ key: 'rcSheets.inpres.fig.webTies', clause: seis.web.clause, params: { a: Math.round(crossTies.along * 100), u: Math.round(crossTies.up * 100) } });
  } else if (aciLike && curtains === 2 && rhoV > 0.01) {
    const dia = tieFor(a.vertical.diameter);
    crossTies = { along: 2 * a.vertical.spacing, up: notAbove(tieSpacingLimit(a.vertical.diameter, dia, t), a.horizontal.spacing), dia, clause: cite('§11.7.4.1', '14.3.6') };
    notes.push({ key: 'rcSheets.wallFig.n.ties', clause: cite('§11.7.4.1', '14.3.6'), params: { a: Math.round(crossTies.along * 100), u: Math.round(crossTies.up * 100) } });
  } else if (aciLike && curtains === 2) {
    notes.push({ key: 'rcSheets.wallFig.n.noTies', clause: cite('§11.7.4.1', '14.3.6'), params: { rho: (rhoV * 100).toFixed(2) } });
  }
  const vl = row.vLaps?.find((x) => x.dia === a.vertical.diameter);
  if (vl && (row.onFooting || row.stack?.above)) {
    const clause = by103 ? by103.laps : fam === 'aci' ? (vl.tension ? (seis ? '§25.5.2, §18.10.2.3' : '§25.5.2') : '§25.5.5.1') : fam === 'ec2' ? eu('8.7.3') : cite('9.2.5', '12.15');
    if (row.onFooting) notes.push({ key: 'rcSheets.wallFig.n.dowels', clause, params: { lap: Math.round(vl.lap * 100) } });
    if (row.stack?.above) notes.push({ key: 'rcSheets.wallFig.n.lapUp', clause, params: { lap: Math.round(vl.lap * 100) } });
  }
  const columns = row.pier?.columns ?? [];
  if (row.pier) notes.push({ key: 'rcSheets.wallFig.n.pier', clause: '§22.4', params: { name: row.pier.name, ratio: row.pier.ratio.toFixed(2) } });
  for (const c of columns) notes.push({ key: 'rcSheets.wallFig.n.pierColumn', clause: '', params: { name: columnTag(c), bars: c.label, tdia: c.tieDia, ts: Math.round(c.tieSpacing * 1000) / 10 } });
  const held = row.laps?.ties, lapOf = (dia: number) => row.vLaps?.find((x) => x.dia === dia)?.lap ?? 0, edge = boundary?.ties ? boundary.length : 0;
  const lapTies = held && curtains === 2 ? { dia: held.dia, at: verticals.filter((v) => v.y < t / 2 && v.x > edge + 1e-9 && v.x < L - edge - 1e-9).flatMap((v) => wallLevels(lapOf(v.dia), held.spacing).map((z): [number, number] => [v.x, v.rise! + z])) } : undefined;
  return { ...(lapTies ? { lapTies } : {}), length: L, thickness: t, cover, verticals, horizontals: { dia: a.horizontal.diameter, spacing: a.horizontal.spacing, y: hy }, ends, boundary, crossTies, columns, notes };
}

/** Bars at a spacing up a height (or along a length), the first `first` in (half a spacing unless given); one kept in so many past `maxLines`. */
export function wallLevels(span: number, s: number, maxLines = Infinity, first = s / 2): number[] {
  const n = Math.max(1, Math.floor((span - first) / s) + 1);
  const every = Number.isFinite(maxLines) ? Math.ceil(n / maxLines) : 1;
  return Array.from({ length: Math.ceil(n / every) }, (_, i) => first + i * every * s);
}

/** Which way a wall's vertical is cranked in to lap beside the bar above it, along and across the wall: toward the middle plane, or for a single curtain along it toward the wall's middle. */
export function wallInward(v: { x: number; y: number }, r: Pick<WallRow, 'length' | 'thickness'>): [number, number] {
  const across = v.y - r.thickness / 2;
  return Math.abs(across) > 1e-4 ? [0, -Math.sign(across)] : [v.x < r.length / 2 ? 1 : -1, 0];
}

/** Where a wall's first horizontal or hoop goes up its storey, m: over a footing min(5 cm; s/2) above its top, as a column's first tie; over a floor half a spacing above the floor's mid-plane. */
export const firstLevel = (r: Pick<WallRow, 'onFooting'>, s: number): number => (r.onFooting ? Math.min(0.05, s / 2) : s / 2);
