/**
 * The reinforcement sheets' rows as the memoria's concrete elements: per family, the adopted bars,
 * each verification with its clause, and the row's status. A row whose bars nobody adopted is
 * printed with the proposal and held by that, so it never reads as satisfying.
 */
import { statusOfRatio, type CheckRow, type DesignStatus } from '../design-contract';
import type { MemoriaElement } from '../report/memoria/types';
import { t } from '../i18n';
import { groupsLabel, meshLabel, stirrupsLabel } from '../rc-sheets/bars';
import { columnLabel, sectionSize, tieLabel, type ColumnRow } from '../rc-sheets/column-row';
import { wallLabel, type WallRow } from '../rc-sheets/wall-row';
import { dowelsText } from '../rc-sheets/footing-dowels';
import { SLAB_FACES, type SlabRow } from '../rc-sheets/slab-row';
import { sideBarsPlaced, sidesText } from '../rc-sheets/side-bars';
import { SHEET_CODES, type CheckLine, type SheetCode } from '../rc-sheets/types';
import { localizeCriterion } from '../rc-sheets/criteria';
import type { BeamRow } from '../rc-sheets/beam-row';
import type { LineLayout } from '../rc-sheets/beam-line';
import type { PunchingRow } from '../rc-sheets/punching-row';
import type { FootingRow } from '../rc-sheets/footing-types';
import { meshText } from '../rc-sheets/footing-mesh';

type Tr = (key: string, params?: Record<string, string | number>) => string;

export interface SheetsForMemoria {
  beam: readonly BeamRow[]; line: readonly LineLayout[]; column: readonly ColumnRow[];
  slab: readonly SlabRow[]; wall: readonly WallRow[]; punching: readonly PunchingRow[];
  footing?: readonly FootingRow[];
}

/** The regulation id and edition the memoria's rows cite for each code the sheets design to. */
export const SHEET_CODE_ROW: Record<SheetCode, { code: string; edition: string }> = {
  'cirsoc201-2025': { code: 'cirsoc-201', edition: '2025' },
  'aci318-19': { code: 'aci-318', edition: '2019' },
  'en1992-1-1': { code: 'en-1992-1-1', edition: '2004' },
  'bs-en1992-1-1': { code: 'bs-en-1992-1-1', edition: '2004' },
  'ts500-2000': { code: 'ts-500', edition: '2000' },
  'is456-2000': { code: 'is-456', edition: '2000' },
  'nbr6118-2023': { code: 'nbr-6118', edition: '2023' },
  'tcvn5574-2018': { code: 'tcvn-5574', edition: '2018' },
  'nsr10-c-2010': { code: 'nsr-10-c', edition: '2010' },
  'ds60-2011': { code: 'ds-60', edition: '2011' },
  'e060-2009': { code: 'e-060', edition: '2009' },
  'ntc-concreto-2023': { code: 'ntc-concreto', edition: '2023' },
  'bnbc2020-concrete': { code: 'bnbc', edition: '2020' },
  'sni2847-2019': { code: 'sni-2847', edition: '2019' },
  'ce2021-concrete': { code: 'codigo-estructural-a19', edition: '2021' },
  'ntc2018-concrete': { code: 'ntc-it', edition: '2018' },
};

function statusOf(l: CheckLine): DesignStatus {
  if (!l.ok) return 'fail';
  return l.ratio === undefined ? 'ok' : statusOfRatio(l.ratio);
}

export function sheetCheckRow(l: CheckLine, code: SheetCode, tr: Tr): CheckRow {
  const ratio = l.ratio !== undefined && Number.isFinite(l.ratio) ? l.ratio : null;
  return {
    ...SHEET_CODE_ROW[code], ...(l.clause ? { clause: localizeCriterion(l.clause, tr) } : {}), title: tr(l.label), titleKey: l.label,
    inputs: [
      ...(l.demand ? [{ symbol: tr('rcSheets.v.demand'), value: l.demand }] : []),
      ...(l.capacity ? [{ symbol: tr('rcSheets.v.capacity'), value: l.capacity }] : []),
    ],
    ratio, status: statusOf(l),
  };
}

/** A row's adopted bars as (i18n key, text) pairs: what the memoria and the IFC print of it. */
export function rowBars(r: BeamRow | LineLayout | ColumnRow | SlabRow | WallRow, tr: Tr = t): Array<[string, string]> {
  if ('spanAdopted' in r) {
    const a = r.adopted;
    const byPosition = (bars: typeof a.spanBottom) => bars.map((g, i) => `${i + 1}: ${groupsLabel([g])}`).join(' · ');
    const zones = r.zones.map(z => `${z.span + 1} (${z.from}–${z.to} m): ${stirrupsLabel(z.stirrups)}`).join(' · ');
    return [['rcSheets.col.bottom', groupsLabel([a.bottom])], ['rcSheets.col.top', groupsLabel([a.top])],
      ['memo.rc.supportTop', byPosition(a.supportTop)], ['rcSheets.line.kind.span', byPosition(a.spanBottom)],
      ...(a.bent?.length ? [['rcSheets.line.kind.bent', byPosition(a.bent)] as [string, string]] : []),
      ...(r.sides?.length ? [['rcSheets.line.kind.side', r.sides.map((s) => `${s.span + 1}: ${sidesText(s.perSide, s.dia)}`).join(' · ')] as [string, string]] : []),
      ['rcSheets.col.stirrups', zones]];
  }
  if (r.family === 'beam') {
    const a = r.adopted, sides = sideBarsPlaced(a);
    const face = (f: 'top' | 'bottom') => a.at
      ? (['start', 'span', 'end'] as const).map((station, i) => `${['I', tr('rcSheets.planFig.kind.span'), 'J'][i]}: ${groupsLabel(a.at?.[station]?.[f] ?? a[f])}`).join(' · ')
      : groupsLabel(a[f]);
    return [['rcSheets.col.bottom', face('bottom')], ['rcSheets.col.top', face('top')], ['rcSheets.col.stirrups', stirrupsLabel(a.stirrups)],
      ...(sides.perSide ? [['rcSheets.line.kind.side', sidesText(sides.perSide, sides.dia)] as [string, string]] : [])];
  }
  if (r.family === 'column') return [['rcSheets.col.bars', columnLabel(r.adopted)], ['rcSheets.col.ties', tieLabel(r.adopted)]];
  if (r.family === 'slab') return SLAB_FACES.map((f): [string, string] => [`rcSheets.face.${f}`, r.adopted[f].dia ? meshLabel(r.adopted[f]) : '—']);
  return [['rcSheets.col.bars', wallLabel(r.adopted)]];
}

export function sheetsMemoriaElements(rows: SheetsForMemoria, code: SheetCode, tr: Tr, n2: (v: number) => string): MemoriaElement[] {
  const cm = (v: number) => n2(v * 100);
  const codeDatum: [string, string] = [tr('rcSheets.code'), SHEET_CODES[code].name];
  const notice = tr('rcSheets.testingNotice');
  const held = (adopted: boolean) => (adopted ? {} : { heldBy: [tr('memo.rc.notAdopted')] });
  const level = (l?: string) => (l ? { level: l } : {});
  const checks = (v: readonly CheckLine[]) => v.map((l) => sheetCheckRow(l, code, tr));
  const bars = (r: Parameters<typeof rowBars>[0]) => rowBars(r, tr).map(([k, v]): [string, string] => [tr(k), v]);
  const out: MemoriaElement[] = [];
  for (const l of rows.line) {
    out.push({
      id: `rc-${l.key}`, family: 'beam', name: `${l.name} — ${tr('memo.rc.line')}`, ...level(l.level),
      data: [[tr('memo.el.length'), `${n2(l.length)} m`], ...bars(l), codeDatum],
      rows: checks(l.verifications), notes: [notice], ...held(l.isAdopted),
    });
  }
  for (const r of rows.beam) {
    out.push({
      id: `rc-${r.key}`, family: 'beam', name: r.name, ...level(r.level),
      data: [[tr('memo.el.section'), `${cm(r.b)}×${cm(r.h)} cm`], [tr('memo.el.length'), `${n2(r.length)} m`], ...bars(r), codeDatum],
      rows: checks(r.verifications), notes: [notice], ...held(r.isAdopted),
    });
  }
  for (const r of rows.column) {
    out.push({
      id: `rc-${r.key}`, family: 'column', name: r.name, ...level(r.level),
      data: [[tr('memo.el.section'), `${sectionSize(r, cm)} cm`], [tr('memo.el.length'), `${n2(r.length)} m`], ...bars(r), codeDatum],
      rows: checks(r.verifications), notes: [notice], ...held(r.isAdopted),
    });
  }
  for (const r of rows.slab) {
    out.push({
      id: `rc-${r.key}`, family: 'slab', name: r.name, ...level(r.level),
      data: [[tr('memo.el.thickness'), `${cm(r.h)} cm`], [tr('memo.el.span'), `${n2(r.lx)} × ${n2(r.ly)} m`], ...bars(r), codeDatum],
      rows: checks(r.verifications), notes: [notice], ...held(r.isAdopted),
    });
  }
  for (const r of rows.wall) {
    out.push({
      id: `rc-${r.key}`, family: 'wall', name: r.name, ...level(r.level),
      data: [[tr('memo.el.size'), `${n2(r.length)} × ${n2(r.height)} × ${n2(r.thickness)} m`], ...bars(r), codeDatum],
      rows: checks(r.verifications), notes: [notice], ...held(r.isAdopted),
    });
  }
  for (const r of rows.punching) {
    out.push({
      id: `rc-${r.key}`, family: 'slab', name: `${r.name} — ${tr('rcSheets.family.punching')}`, ...level(r.level),
      data: [[tr('rcSheets.s.punchPosition'), r.position], codeDatum], rows: checks(r.verifications), notes: [notice],
    });
  }
  for (const r of rows.footing ?? []) {
    out.push({
      id: `rc-${r.key}`, family: 'footing', name: r.name, ...level(r.level),
      data: [
        ...(r.B > 0 ? [[tr('memo.el.size'), `${n2(r.B)} × ${n2(r.L)} × ${n2(r.h)} m`] as [string, string]] : []),
        ...(r.uncovered ? [] : [[tr('rcSheets.foot.mesh.x'), meshText(r.adopted.x)], [tr('rcSheets.foot.mesh.y'), meshText(r.adopted.y)]] as Array<[string, string]>),
        ...(r.adopted.dowels && !r.uncovered ? [[tr('rcSheets.foot.dowels'), dowelsText(r)] as [string, string]] : []),
        codeDatum,
      ],
      rows: checks(r.verifications), notes: [notice], ...held(r.isAdopted),
    });
  }
  return out;
}
