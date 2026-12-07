/**
 * The bridge's reinforcement as the panel, the schedule and the exports read it: worked out from
 * the bridge's analysis while it answers the model on screen, once per analysis and settings.
 */
import { modelStore } from './model.svelte';
import { bridgeUi } from './bridge.svelte';
import { bridgeData, ownStrands } from '../bridge/apply';
import { bridgeRebar, rebarSchedule, type BridgeRebar, type RebarElement } from '../bridge/rebar';
import { scheduleBvbs, scheduleCsv, scheduleSheet, shapeText } from '../rc-sheets/schedule/exports';
import type { BendingSchedule } from '../rc-sheets/schedule/schedule';
import type { WorkbookSheet } from '../export/workbook-cells';
import { i18n, t, tp } from '../i18n';
import { designCodeName } from '../bridge/codes';

let memo: { results: unknown; checks: unknown; spec: string; locale: string; value: { rb: BridgeRebar; schedule: BendingSchedule } } | null = null;

function memberLength(id: number): number {
  const e = modelStore.elements.get(id);
  const a = e && modelStore.nodes.get(e.nodeI), b = e && modelStore.nodes.get(e.nodeJ);
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) : 0;
}

function memberEnds(id: number): [number, number] | null {
  const e = modelStore.elements.get(id);
  return e ? [e.nodeI, e.nodeJ] : null;
}

/** The bars' grade as the bending machine's file names it: the code's steel at the design yield. */
function gradeOf(spec: { code: string; design: { fy: number } } | undefined): string {
  const fy = spec?.design.fy ?? 420;
  return spec?.code === 'eurocode' ? `B${Math.round(fy)}` : spec?.code === 'aashto' ? `A615 Gr ${Math.round(fy / 6.895 / 5) * 5}` : `ADN ${Math.round(fy)}`;
}

/** A support by what it is: abutments 1 and 2, piers by their order. */
export function supportName(k: number): string {
  const n = bridgeData()?.spec.supports.length ?? 0;
  return k === 0 || k === n - 1 ? tp('bridge.rebar.abutment', { n: k === 0 ? 1 : 2 }) : tp('bridge.rebar.pier', { n: k });
}

/** The bearing lines numbered from 1 in the order they stand. */
function lineRanks(rb: BridgeRebar): Map<number, number> {
  return new Map([...new Set(rb.bearings.map((b) => b.line))].sort((a, b) => a - b).map((l, i) => [l, i + 1]));
}

export function elementName(e: RebarElement, ranks?: Map<number, number>): string {
  const w = e.where;
  switch (e.kind) {
    case 'girder': return tp('bridge.rebar.el.girder', { g: (w.line ?? 0) + 1, s: (w.span ?? 0) + 1 });
    case 'deck': return tp('bridge.rebar.el.deck', { s: (w.span ?? 0) + 1 });
    case 'slabDeck': return tp('bridge.rebar.el.slabDeck', { s: (w.span ?? 0) + 1 });
    case 'box': return tp('bridge.rebar.el.box', { s: (w.span ?? 0) + 1 });
    case 'deckPier': return tp('bridge.rebar.el.deckPier', { p: supportName(w.support ?? 0) });
    case 'diaphragm': return tp('bridge.rebar.el.diaphragm', { s: (w.span ?? 0) + 1, g: (w.line ?? 0) + 1, h: (w.line ?? 0) + 2 });
    case 'cap': return tp('bridge.rebar.el.cap', { p: supportName(w.support ?? 0) });
    case 'column': return tp('bridge.rebar.el.column', { i: (w.index ?? 0) + 1, p: supportName(w.support ?? 0) });
    case 'pedestal': return tp('bridge.rebar.el.pedestal', { p: supportName(w.support ?? 0), l: ranks?.get(w.line ?? 0) ?? (w.line ?? 0) + 1 });
  }
}

export function elementPlace(e: RebarElement): string {
  return e.where.span !== undefined ? tp('bridge.rebar.span', { s: e.where.span + 1 }) : supportName(e.where.support ?? 0);
}

/** The reinforcement of the bridge on screen, or null while its analysis does not answer the model. */
export function bridgeRebarNow(): { rb: BridgeRebar; schedule: BendingSchedule; ranks: Map<number, number> } | null {
  const data = bridgeData(), results = bridgeUi.results;
  if (!data || !results || !bridgeUi.current) return null;
  const spec = JSON.stringify(data.spec);
  if (!memo || memo.results !== results || memo.checks !== bridgeUi.checks || memo.spec !== spec || memo.locale !== i18n.locale) {
    const rb = bridgeRebar({ spec: data.spec, map: data.map, results, checks: bridgeUi.checks, memberLength, memberEnds, strandsOf: ownStrands });
    const ranks = lineRanks(rb);
    memo = { results, checks: bridgeUi.checks, spec, locale: i18n.locale, value: { rb, schedule: rebarSchedule(rb, (e) => ({ name: elementName(e, ranks), level: '' }), data.spec.code) } };
  }
  return { ...memo.value, ranks: lineRanks(memo.value.rb) };
}

const r2 = (v: number) => Number(v.toFixed(2));
const r1 = (v: number) => Number(v.toFixed(1));

/** The workbook's sheets of the bridge's reinforcement: every element's checks and bars, the strands, the stressing record, the bearings, and the bending schedule's views. */
export function rebarSheets(rb: BridgeRebar, schedule: BendingSchedule, ranks: Map<number, number>): WorkbookSheet[] {
  const code = designCodeName(bridgeData()?.spec.code ?? 'cirsoc801'), ec = bridgeData()?.spec.code === 'eurocode';
  const sheets: WorkbookSheet[] = [];
  sheets.push({ name: 'Rebar checks', rows: [
    ['Element', 'Where', 'Check', 'Article', 'Demand', 'Capacity', 'Unit', 'η'],
    ...rb.elements.flatMap((e) => e.checks.map((c) => [elementName(e, ranks), elementPlace(e), t(`bridge.rebar.check.${c.key}`), c.clause, r2(c.demand), r2(c.capacity), c.unit, Number.isFinite(c.ratio) ? r2(c.ratio) : '∞'])),
  ] });
  sheets.push({ name: 'Rebar bars', rows: [
    ['Element', 'Where', 'Bar', 'Ø (mm)', 'Count', 'Spacing (mm)', 'Shape'],
    ...rb.elements.flatMap((e) => e.bars.map((b) => [elementName(e, ranks), elementPlace(e), t(`bridge.rebar.bar.${b.role}`), b.dia, b.count, b.spacing ? Math.round(b.spacing * 1000) : '', shapeText(b.shape)])),
  ] });
  const zones = rb.elements.filter((e) => e.zones?.length);
  if (zones.length) sheets.push({ name: 'Girder stirrup zones', rows: [
    ['Girder', 'From (m)', 'To (m)', 'Spacing (mm)', 'Ø (mm)', 'Legs', 'Zone'],
    ...zones.flatMap((e) => e.zones!.map((z) => [elementName(e, ranks), r2(z.from), r2(z.to), Math.round(z.spacing * 1000), z.dia, z.legs, z.why])),
  ] });
  if (rb.strands.length) sheets.push({ name: 'Strand schedule', rows: [
    ['Girders', 'Length (m)', 'Strand (mm)', 'Strands', 'Row y (mm)', 'In row', 'Sheathed', 'Sheathed length (m)', 'Jack stress (MPa)', 'Jack force per strand (kN)', 'Jack force total (kN)', 'Elongation (mm)', "f'ci (MPa)", 'Camber at transfer (mm)', 'Camber at erection (mm)'],
    ...rb.strands.flatMap((s) => [
      ...s.rows.map((row, i) => [i === 0 ? s.girders.length : '', i === 0 ? r2(s.length) : '', s.strand, i === 0 ? s.count : '', Math.round(row.y * 1000), row.count, row.debonded, r2(row.debondLength), i === 0 ? r1(s.jackStress) : '', i === 0 ? r1(s.jackPerStrand) : '', i === 0 ? r1(s.jackTotal) : '', i === 0 ? r1(s.elongation * 1000) : '', i === 0 ? s.fci : '', i === 0 && s.camber ? r1(s.camber.transfer * 1000) : '', i === 0 && s.camber ? r1(s.camber.erection * 1000) : '']),
      ...(s.harped ? [['', '', s.strand, '', `harped ${Math.round(s.harped.yEnd * 1000)} → ${Math.round(s.harped.yHold * 1000)}`, s.harped.count, 0, `hold-down at ${r2(s.harped.holdFromEnd)} m`, '', '', '', '', '', '', '']] : []),
    ]),
  ] });
  if (rb.stressing) {
    const st = rb.stressing;
    sheets.push({ name: 'Stressing record', rows: [
      [`${st.tendons} tendons × ${st.strands} strands Ø${st.strand} mm; jack ${r1(st.jackStress)} MPa = ${r1(st.jackForce)} kN per tendon; elongation ${r1(st.elongation.start * 1000)} mm${st.elongation.end !== null ? ` + ${r1(st.elongation.end * 1000)} mm` : ''}; set reaches ${r2(st.setLength)} m`],
      ['s (m)', 'Height above soffit (m)', 'After friction and set (kN)', 'At transfer (kN)', 'After all losses (kN)'],
      ...st.stations.map((x) => [r2(x.s), Number(x.height.toFixed(3)), r1(x.stressed), r1(x.transfer), r1(x.final)]),
    ] });
  }
  sheets.push({ name: 'Bearing schedule', rows: [
    ['Support', 'Line', 'Type', 'Bearings', 'Permanent (kN)', ec ? 'Characteristic max (kN)' : 'Service max (kN)', ec ? 'Characteristic min (kN)' : 'Service min (kN)', ec ? 'ULS 6.10 (kN)' : 'Strength I (kN)', 'Horizontal (kN)', 'Movement (mm)', 'Pad L × W (mm)', 'Layers × hri (mm)', 'Pad height (mm)', 'Pad stiffness (kN/m)', 'Model stiffness (kN/m)'],
    ...rb.bearings.map((b) => [supportName(b.support), ranks.get(b.line) ?? b.line + 1, t(`bridge.bearing.${b.kind}`), b.count, r1(b.permanent), r1(b.serviceMax), r1(b.serviceMin), r1(b.strength), r1(b.horizontal), r1(b.movement),
      b.pad ? `${Math.round(b.pad.L * 1000)} × ${Math.round(b.pad.W * 1000)}` : '', b.pad ? `${b.pad.layers} × ${Math.round(b.pad.hri * 1000)}` : '', b.pad ? r1(b.pad.height * 1000) : '', b.pad ? Math.round(b.pad.stiffness) : '', b.pad ? Math.round(b.pad.modelStiffness) : '']),
  ] });
  if (rb.seats.length) sheets.push({ name: 'Seat widths', rows: [['Support', 'Required N (mm)', 'Provided (mm)'], ...rb.seats.map((s) => [supportName(s.support), Math.round(s.required * 1000), s.provided === null ? '' : Math.round(s.provided * 1000)])] });
  sheets.push({ ...scheduleSheet(schedule, t, code, 'element'), name: 'Bending schedule' });
  return sheets;
}

/** The sheet names `rebarSheets` writes, for the export dialog's choices. */
export const REBAR_SHEETS = ['Rebar checks', 'Rebar bars', 'Girder stirrup zones', 'Strand schedule', 'Stressing record', 'Bearing schedule', 'Seat widths', 'Bending schedule'] as const;

/** The calculation report's tables of the reinforcement: each element with what governs it, the bearings, the seats, the strands, the stressing record and the steel by diameter. */
export function rebarReportTables(): Array<{ title: string; head: Array<string | number>; rows: Array<Array<string | number>> }> {
  const now = bridgeRebarNow();
  if (!now) return [];
  const { rb, schedule, ranks } = now;
  const sheets = rebarSheets(rb, schedule, ranks);
  const pick = (name: string) => sheets.find((x) => x.name === name);
  const out: Array<{ title: string; head: Array<string | number>; rows: Array<Array<string | number>> }> = [];
  out.push({
    title: t('bridge.rebar.title'),
    head: [t('bridge.rebar.element'), t('bridge.wb.check'), 'η', t('bridge.rebar.bar')],
    rows: rb.elements.map((e) => {
      const g = e.checks.reduce((a, b) => (b.ratio > a.ratio ? b : a), e.checks[0] ?? { key: '', clause: '', ratio: 0 } as never);
      return [elementName(e, ranks), g.key ? `${t(`bridge.rebar.check.${g.key}`)} (${g.clause})` : '', Number.isFinite(g.ratio) ? r2(g.ratio) : '∞', e.bars.map((b) => `${b.count} Ø${b.dia}${b.spacing ? ` @ ${Math.round(b.spacing * 1000)}` : ''}`).join(' · ')];
    }),
  });
  for (const [name, key] of [['Bearing schedule', 'bridge.rebar.bearingSchedule'], ['Seat widths', 'bridge.rebar.seats'], ['Strand schedule', 'bridge.rebar.strandSchedule'], ['Stressing record', 'bridge.rebar.stressing']] as const) {
    const sh = pick(name);
    if (!sh) continue;
    const headAt = sh.rows.findIndex((row) => row.length > 1);
    out.push({ title: t(key), head: sh.rows[headAt] ?? [], rows: sh.rows.slice(headAt + 1) });
  }
  out.push({ title: t('bridge.rebar.schedule'), head: ['Ø (mm)', 'm', 'kg', `kg (+${Math.round(schedule.waste * 100)} %)`], rows: [...schedule.byDiameter.map((d) => [d.dia, r1(d.length), r1(d.kg), r1(d.withWaste)]), ['Σ', r1(schedule.total.length), r1(schedule.total.kg), r1(schedule.total.withWaste)]] });
  return out;
}

export async function downloadBridgeRebar(kind: 'csv' | 'xlsx' | 'bvbs'): Promise<void> {
  const now = bridgeRebarNow();
  if (!now) return;
  const name = (modelStore.model.name || 'bridge').replace(/[^\w.-]+/g, '-');
  const { downloadResultText } = await import('../export/provenance-attach');
  if (kind === 'csv') { await downloadResultText(scheduleCsv(now.schedule, t), `${name}-bending-schedule.csv`, 'text/csv'); return; }
  if (kind === 'bvbs') { await downloadResultText(scheduleBvbs(now.schedule, { project: name, index: '1', grade: gradeOf(bridgeData()?.spec) }), `${name}.abs`, 'text/plain'); return; }
  const { exportToExcel } = await import('../export/excel');
  await exportToExcel({ filename: `${name}-rebar.xlsx`, onlyExtras: true, extraSheets: rebarSheets(now.rb, now.schedule, now.ranks), provenance: false, modelOnly: true });
}
