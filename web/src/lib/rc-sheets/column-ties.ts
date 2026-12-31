import { ec2SetOf } from './ec2/basis';
import { aci08SetOf } from './aci318-08/basis';
import { t } from '../i18n';
/**
 * Where a column's ties go along its storey, as its code places them: zones of one spacing each
 * (the ends, a lap, the middle, the joint above) and the ties themselves, for the elevation.
 *
 * ACI 318-19 and CIRSOC 201-2025 space ties evenly (§25.7.2.1) with the first and the last at
 * half a spacing from the slab and from the beams above (§10.7.6.2); with chapter 18 the hoops are
 * at so over lo from each joint face (§18.7.5.1, §18.7.5.3), at min(6·db; 150 mm) between
 * (§18.7.5.5), at so over a lap kept to the middle half (§18.7.4.3) and through the joint
 * (§18.8.3.1). EN 1992-1-1 takes 0.6·scl,max within max(b; h) of a beam or slab and over a lap of
 * bars larger than 14 mm, with three ties at least in the lap (9.5.3(4)), and scl,max between
 * (9.5.3(3)). TS 500 spaces them evenly (7.4.1), closer over a lap (9.2.5a); its confinement zones
 * are TBDY 2018's. Where
 * the project asks for denser ends (`columnEndZones`, the design's own rule) and the code asks
 * for none, they are drawn as the design places them. Between the ends a spacing never opens
 * beyond what the row's shear check leaves room for.
 */
import { lapHoops } from './ts500/column-design';
import { columnEndZoneGeometry, minimumColumnTieSpacing } from '../engine/design/column-end-zone';
import { roundDown } from './bars';
import { layoutDias } from './column-layout';
import type { ColumnRow } from './column-row';
import type { Fmt } from './format';
import { check, type CheckLine, type SheetCode } from './types';

export type TieZoneKind = 'end' | 'middle' | 'lap' | 'joint';
/** `confined`: where chapter 18 asks its Ash of the hoops (§18.7.5.4, §18.8.3.1), with the crossties the design gives that zone. */
export interface TieZone { kind: TieZoneKind; from: number; to: number; spacing: number; clause: string; confined?: true }

/** Why the storey looks as it does, as i18n keys: one spacing by the code, ends asked by the project, the shear holding the middle. */
export type TieNote = 'rcSheets.elev.n.oneSpacingAci' | 'rcSheets.elev.n.oneSpacingTs500' | 'rcSheets.elev.n.oneSpacingIs456' | 'rcSheets.elev.n.oneSpacingNbr6118' | 'rcSheets.elev.n.oneSpacingTcvn5574' | 'rcSheets.elev.n.oneSpacingAci08' | 'rcSheets.elev.n.oneSpacingNtc2018' | 'rcSheets.elev.n.projectEnds' | 'rcSheets.elev.n.shearHolds' | 'rcSheets.elev.n.ruleHolds' | 'rcSheets.elev.n.spiral';

export interface ColumnTieLayout {
  /** Clear height between the beam or slab below and the deepest beam above, m. */
  clear: number;
  /** Depth of the joints below and above, m. */
  jointBottom: number; jointTop: number;
  /** Drawn within the storey; `fits` false where the lap the bars need is longer than the room the code gives it. */
  lap: { from: number; to: number; fits: boolean } | null;
  /** Measured up from the face of the joint below; the joint above runs from `clear` to `clear + jointTop`. */
  zones: TieZone[];
  ties: number[];
  /** Wound unbroken from the face of the joint below to that of the joint above, `ties` then only the hoops through the joint; `turns` between its flat ends. */
  spiral?: { from: number; to: number; pitch: number; turns: number };
  dia: number;
  notes: TieNote[];
}

/** The end zone of a b × h column of clear height `clear` tied at `spacing`, m: what `columnEndZones` asks, wherever it is drawn or designed. */
export function columnEndZone(b: number, h: number, clear: number, spacing: number, floor = minimumColumnTieSpacing): { endLength: number; endSpacing: number } {
  return columnEndZoneGeometry(b, h, clear, spacing, floor, spacing);
}

const family = (code: SheetCode): 'aci' | 'ec2' | 'ntc2018' | 'ts500' | 'is456' | 'nbr6118' | 'tcvn5574' | 'aci08' => (code === 'ntc2018-concrete' ? 'ntc2018' : aci08SetOf(code) ? 'aci08' : ec2SetOf(code) ? 'ec2' : code === 'ts500-2000' ? 'ts500' : code === 'is456-2000' ? 'is456' : code === 'nbr6118-2023' ? 'nbr6118' : code === 'tcvn5574-2018' ? 'tcvn5574' : 'aci');

/** The clauses of the codes that ask one tie spacing over the height: the spacing, the ends the project makes denser, the lap and the joint. */
const ONE_SPACING = {
  aci: { middle: '§25.7.2.1, §10.7.6.2', ends: '§25.7.2.1', note: 'rcSheets.elev.n.oneSpacingAci', joint: '§15.7.1' },
  ts500: { middle: '7.4.1', ends: '7.4.1', note: 'rcSheets.elev.n.oneSpacingTs500', joint: '7.4.1' },
  is456: { middle: '26.5.3.2(c)', ends: '26.5.3.2', note: 'rcSheets.elev.n.oneSpacingIs456', joint: '26.5.3.2' },
  nbr6118: { middle: '18.4.3', ends: '18.4.3', note: 'rcSheets.elev.n.oneSpacingNbr6118', joint: '18.4.3' },
  tcvn5574: { middle: '10.3.4', ends: '10.3.4', note: 'rcSheets.elev.n.oneSpacingTcvn5574', joint: '10.3.4' },
  ntc2018: { middle: '4.1.6.1.2', ends: '4.1.6.1.2', note: 'rcSheets.elev.n.oneSpacingNtc2018', joint: '4.1.6.1.2' },
  aci08: { middle: '7.10.5.2', ends: '7.10.5.2', note: 'rcSheets.elev.n.oneSpacingAci08', joint: '7.10.5.4' },
} as const;

/** The widest spacing between the ends the shear check allows, given its use at the zone spacing. */
const shearRoom = (row: ColumnRow, s: number) => s / Math.max(row.checks.shearX, row.checks.shearY, 1e-6);

export function columnTieLayout(row: ColumnRow, code: SheetCode, opts: { endZones?: boolean } = {}): ColumnTieLayout {
  const a = row.adopted;
  const clear = Math.max(0.1, row.demand.lu);
  const jointBottom = row.demand.joints?.bottom ?? 0, jointTop = row.demand.joints?.top ?? 0;
  const s = Math.max(0.025, a.tieSpacing);
  const thinnest = Math.min(...layoutDias(a)), longest = Math.max(...layoutDias(a));
  const fam = family(code);
  const zones: TieZone[] = [];
  const notes: TieNote[] = [];
  let lap: ColumnTieLayout['lap'] = null;
  // The shear check can hold the middle closer than its rule; the clause then names both.
  const middle = (rule: number, clause: string, shearClause?: string) => {
    const room = shearClause ? shearRoom(row, s) : Infinity;
    const spacing = Math.round(Math.max(s, roundDown(Math.min(rule, room) + 1e-6)) * 1e6) / 1e6;
    zones.push({ kind: 'middle', from: 0, to: clear, spacing, clause: room < rule - 1e-9 ? `${clause}, ${shearClause}` : clause });
    if (rule > s + 1e-9 && spacing <= s + 1e-9) {
      if (roundDown(rule + 1e-6) <= s + 1e-9) notes.push('rcSheets.elev.n.ruleHolds');
      else if (room < rule) notes.push('rcSheets.elev.n.shearHolds');
    }
  };
  /** The project's denser ends over a code that asks for one spacing. */
  const projectEnds = (clause: string) => {
    const z = columnEndZone(row.b, row.h, clear, s, row.tieFloor);
    const lo = Math.min(z.endLength, clear / 2);
    zones.push({ kind: 'end', from: 0, to: lo, spacing: z.endSpacing, clause }, { kind: 'end', from: clear - lo, to: clear, spacing: z.endSpacing, clause });
    notes.push('rcSheets.elev.n.projectEnds');
  };

  if (row.confinement && (fam === 'aci' || row.confinement.clauses)) {
    const lo = Math.min(row.confinement.lo, clear / 2);
    const named = row.confinement.clauses, end = named?.end ?? '§18.7.5.1, §18.7.5.3';
    if (row.confinement.middle !== undefined) { middle(row.confinement.middle, named?.middle ?? ''); if (row.confinement.tied) zones.at(-1)!.confined = true; }
    else middle(Math.min(0.006 * thinnest, 0.15, row.checks.tieMax), '§18.7.5.5', '§22.5');
    zones.push({ kind: 'end', from: 0, to: lo, spacing: s, clause: end, confined: true }, { kind: 'end', from: clear - lo, to: clear, spacing: s, clause: end, confined: true });
    if (row.lap && row.confinement.lapAtFloor) {
      lap = { from: 0, to: Math.min(row.lap.length, clear), fits: row.lap.length <= clear + 1e-6 };
      zones.push({ kind: 'lap', from: lap.from, to: lap.to, spacing: s, clause: named?.lap ?? '§18.14.3' });
    } else if (row.lap) {
      const room = row.confinement.lapRoom ?? clear / 2, l = Math.min(row.lap.length, room);
      lap = { from: clear / 2 - l / 2, to: clear / 2 + l / 2, fits: row.lap.length <= room + 1e-6 };
      zones.push({ kind: 'lap', from: lap.from, to: lap.to, spacing: s, clause: named?.lap ?? '§18.7.4.3' });
    }
    if (jointTop > 0) zones.push({ kind: 'joint', from: clear, to: clear + jointTop, spacing: s, clause: named?.joint ?? '§18.8.3.1', confined: true });
  } else if (fam === 'ec2') {
    const scl = row.checks.tieMax / 0.6;
    const near = Math.min(Math.max(row.b, row.h), clear / 2);
    middle(scl, '9.5.3(3)', '6.2');
    zones.push({ kind: 'end', from: 0, to: near, spacing: s, clause: '9.5.3(4)' }, { kind: 'end', from: clear - near, to: clear, spacing: s, clause: '9.5.3(4)' });
    if (row.lap) {
      lap = { from: 0, to: Math.min(row.lap.length, clear), fits: row.lap.length <= clear + 1e-6 };
      if (longest > 14) zones.push({ kind: 'lap', from: lap.from, to: lap.to, spacing: Math.min(s, roundDown((lap.to - lap.from) / 3, 0.005)), clause: '9.5.3(4)' });
    }
    if (jointTop > 0) zones.push({ kind: 'joint', from: clear, to: clear + jointTop, spacing: s, clause: '9.5.3(4)' });
  } else {
    const old = aci08SetOf(code), table = ONE_SPACING[fam], one = old ? { ...table, middle: old.ref(table.middle), ends: old.ref(table.ends), joint: old.ref(table.joint) } : table;
    middle(s, one.middle);
    if (row.endHoops) {
      const { so, clause } = row.endHoops, lo = Math.min(row.endHoops.lo, clear / 2), confined = row.checks.crossties.confined ? { confined: true as const } : {};
      zones.push({ kind: 'end', from: 0, to: lo, spacing: so, clause, ...confined }, { kind: 'end', from: clear - lo, to: clear, spacing: so, clause, ...confined });
    }
    if (opts.endZones) projectEnds(one.ends);
    else if (!row.endHoops) notes.push(one.note);
    if (row.lap) {
      lap = { from: 0, to: Math.min(row.lap.length, clear), fits: row.lap.length <= clear + 1e-6 };
      zones.push({ kind: 'lap', from: lap.from, to: lap.to, spacing: fam === 'ts500' ? Math.min(s, roundDown(lapHoops(Math.min(row.b, row.h), lap.to - lap.from), 0.005)) : s, clause: fam === 'aci' ? (row.lap.tension ? '§25.5.2' : '§25.5.5.1') : fam === 'is456' ? '26.2.5.1' : fam === 'nbr6118' ? '9.5.2' : fam === 'tcvn5574' ? '10.3.6' : fam === 'ntc2018' ? 'EN 1992-1-1 8.7.3' : old ? old.ref(row.lap.tension ? '12.15' : '12.16') : '9.2.5a, 9.2.6a' });
    }
    if (jointTop > 0) zones.push({ kind: 'joint', from: clear, to: clear + jointTop, spacing: s, clause: one.joint });
  }
  if (a.spiral && row.winding) {
    const { clause, hoops } = row.winding, joint = zones.filter((z) => z.kind === 'joint').map((z) => ({ ...z, spacing: hoops }));
    const all: TieZone[] = [{ kind: 'middle', from: 0, to: clear, spacing: a.tieSpacing, clause }, ...joint];
    return { clear, jointBottom, jointTop, lap, zones: all, ties: placeTies(joint), spiral: { from: 0, to: clear, pitch: a.tieSpacing, turns: clear / a.tieSpacing }, dia: a.tieDia, notes: ['rcSheets.elev.n.spiral'] };
  }
  const spans = tieSegments({ clear, jointTop, zones });
  return { clear, jointBottom, jointTop, lap, zones, ties: placeTies(spans), dia: a.tieDia, notes };
}

function placeTies(spans: readonly TieZone[]): number[] {
  const ties: number[] = [];
  for (const [i, z] of spans.entries()) {
    const left = Math.min(z.spacing, spans[i - 1]?.spacing ?? z.spacing) / 2;
    const right = Math.min(z.spacing, spans[i + 1]?.spacing ?? z.spacing) / 2;
    const length = z.to - z.from;
    const intervals = Math.max(0, Math.ceil((length - left - right) / z.spacing - 1e-12));
    if (!Number.isFinite(intervals) || ties.length + intervals + 1 > 2000) throw new RangeError(t('rcSheets.v.columnTieLimit'));
    const scale = length / (left + intervals * z.spacing + right);
    for (let j = 0; j <= intervals; j++) ties.push(z.from + (left + j * z.spacing) * scale);
  }
  return ties;
}

/** How many ties fall in a zone of chapter 18's confinement, each counted once. */
export const confinedTieCount = (layout: ColumnTieLayout): number =>
  layout.ties.filter((y) => layout.zones.some((z) => z.confined && y >= z.from - 1e-6 && y <= z.to + 1e-6)).length;

/** What a zone holds as its label writes it: a spiral's pitch and its turns, or the hoops' spacing and how many. */
export const zoneText = (layout: ColumnTieLayout, z: TieZone, cm: (m: number) => string): string =>
  layout.spiral && z.kind !== 'joint' ? `Ø${layout.dia} p=${cm(z.spacing)} (${cm(layout.spiral.turns / 100)})` : `Ø${layout.dia} c/${cm(z.spacing)} (${tiesIn(layout, z)})`;

/** The turns a spiral shows from the front, each rising half its pitch from one side to the other: the heights it leaves and reaches, m. */
export const spiralFronts = (layout: ColumnTieLayout): Array<[number, number]> => {
  const s = layout.spiral;
  return s ? [[s.from, s.from], ...Array.from({ length: Math.ceil(s.turns - 1e-9) }, (_, i): [number, number] => [s.from + i * s.pitch, Math.min(s.to, s.from + (i + 0.5) * s.pitch)]), [s.to, s.to]] : [];
};

/** How many ties fall in a zone, its ends included. */
export const tiesIn = (layout: ColumnTieLayout, z: TieZone): number => layout.ties.filter((y) => y >= z.from - 1e-6 && y <= z.to + 1e-6).length;

const PRECEDENCE: Record<TieZoneKind, number> = { lap: 3, end: 2, joint: 1, middle: 0 };

/** The storey cut where any zone starts or ends, each piece under the densest zone over it, the same pieces in a row joined: what the elevation dimensions. */
export function tieSegments(layout: Pick<ColumnTieLayout, 'clear' | 'jointTop' | 'zones'>): TieZone[] {
  const top = layout.clear + layout.jointTop;
  const cuts = [...new Set([0, top, ...layout.zones.flatMap((z) => [z.from, z.to])].map((x) => Math.min(top, Math.max(0, x))))].sort((p, q) => p - q);
  const out: TieZone[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const from = cuts[i]!, to = cuts[i + 1]!;
    if (to - from < 1e-6) continue;
    const mid = (from + to) / 2;
    const over = layout.zones.filter((z) => z.from <= mid && z.to >= mid);
    if (!over.length) continue;
    const pick = over.reduce((p, q) => (q.spacing < p.spacing - 1e-9 || (Math.abs(q.spacing - p.spacing) < 1e-9 && PRECEDENCE[q.kind] > PRECEDENCE[p.kind]) ? q : p));
    const piece: TieZone = { ...pick, from, to, ...(over.some(z => z.confined) ? { confined: true } : {}) };
    const prev = out[out.length - 1];
    if (prev && prev.kind === piece.kind && prev.confined === piece.confined && prev.clause === piece.clause && Math.abs(prev.spacing - piece.spacing) < 1e-9 && Math.abs(prev.to - from) < 1e-6) prev.to = to;
    else out.push(piece);
  }
  return out;
}

/** The lap of the bars from below against the room its code gives it in the storey: the middle half under chapter 18 (§18.7.4.3), the clear height otherwise; null with none. */
export function lapFit(row: ColumnRow, code: SheetCode, fmt: Fmt): CheckLine | null {
  if (!row.lap) return null;
  const fam = family(code), clear = Math.max(0.1, row.demand.lu);
  const own = row.confinement?.clauses, middle = (fam === 'aci' || !!own) && !!row.confinement && !row.confinement.lapAtFloor;
  const room = middle ? row.confinement?.lapRoom ?? clear / 2 : clear;
  const clause = own ? own.lap : fam === 'aci' ? (middle ? '§18.7.4.3' : row.lap.tension ? '§25.5.2' : '§25.5.5.1') : fam === 'ec2' ? '8.7.3' : fam === 'is456' ? '26.2.5.1' : fam === 'nbr6118' ? '9.5.2' : fam === 'tcvn5574' ? '10.3.6' : aci08SetOf(code)?.ref(row.lap.tension ? '12.15' : '12.16') ?? '9.2.7';
  return check('rcSheets.v.colLapFit', row.lap.length <= room + 1e-6, { clause, demand: `${fmt(row.lap.length * 100, 0)} cm`, capacity: `≤ ${fmt(room * 100, 0)} cm`, ratio: row.lap.length / room });
}

/** A column row with its lap's room checked (one that does not fit fails the row) and where the lap starts over the joint below, which its footing's dowels read. */
export function withLapFit(row: ColumnRow, code: SheetCode, fmt: Fmt): ColumnRow {
  const v = lapFit(row, code, fmt);
  if (!v || !row.lap) return row;
  const lap = { ...row.lap, from: columnTieLayout(row, code).lap?.from ?? 0 };
  return { ...row, lap, verifications: [...row.verifications, v], ...(v.ok ? {} : { status: 'fail' as const, checks: { ...row.checks, ok: false } }) };
}
