import { planAxis, planOrder, planValue } from '../axes/plan-names';
import type { WorkbookSheet } from '../export/workbook-cells';
import { safeText } from '../export/workbook-cells';
import { groupsArea, groupsLabel, meshArea, meshLabel, stirrupsLabel } from './bars';
import type { BeamRow } from './beam-row';
import type { LineLayout } from './beam-line';
import { columnLabel, crosstiesText, tieLabel, type ColumnRow } from './column-row';
import { barsText, sideBarsOf } from './line-geometry';
import { sidesLabel } from './side-bars';
import { SLAB_FACES, type SlabRow } from './slab-row';
import { wallLabel, type WallRow } from './wall-row';
import type { CheckLine } from './types';
import { readRow, shortName } from './governing';
import type { PunchingRow } from './punching-row';
import type { FootingRow } from './footing-types';
import type { StairRow } from './stair-row';
import { purchaseOrder, type PurchaseOrder } from './schedule/order';
import type { SettingOut } from './fixed-points';
import { meshText } from './footing-mesh';
import { dowelsText } from './footing-dowels';
import { groupDowelRows } from './footing-group-detail';
import { cageText, dropText } from './footing-punching-row';
import type { BendingSchedule } from './schedule/schedule';
import { scheduleSheets } from './schedule/exports';

type Tr = (key: string) => string;
const r2 = (v: number) => Math.round(v * 100) / 100;
const orDash = (v: number | null | undefined) => (v === undefined || v === null || !Number.isFinite(v) ? '—' : r2(v));
const r3 = (v: number) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : '∞');
const cm = (v: number) => Math.round(v * 100);
const fmtOf = (v: number, digits = 2): string => v.toFixed(digits);

export function rcSheetsWorkbook(rows: { beam: BeamRow[]; line?: LineLayout[]; column: ColumnRow[]; slab: SlabRow[]; wall: WallRow[]; punching?: PunchingRow[]; footing?: FootingRow[]; stair?: StairRow[]; levels?: string[]; code: string }, tr: Tr, bending?: BendingSchedule, setting?: readonly SettingOut[], unverified: { left: ReadonlySet<string>; marked: ReadonlySet<string> } = { left: new Set(), marked: new Set() }): WorkbookSheet[] {
  const head = [`${tr('rcSheets.code')}: ${rows.code}`];
  const state = (s: string) => tr(`rcSheets.status.${s}`);
  const name = tr('rcSheets.col.name'), level = tr('rcSheets.col.level'), status = tr('rcSheets.col.status'), ratio = tr('rcSheets.col.ratio'), req = tr('rcSheets.req');

  const governs = tr('rcSheets.col.governs');
  const decides = (r: { verifications: readonly CheckLine[] }) => {
    const { ratio: strength, governs: g } = readRow(r);
    return [strength === null ? '—' : r3(strength), g ? [tr(shortName(g.check.label)), ...(g.member ? [safeText(g.member)] : [])].join(' · ') : '—'];
  };
  const beams: WorkbookSheet['rows'] = [head, [
    name, level, 'b (cm)', 'h (cm)', 'L (m)', 'Mu+ (kN·m)', 'Mu− (kN·m)', 'Vu (kN)', 'Tu (kN·m)',
    `${tr('rcSheets.col.bottom')} ${req} (cm²)`, tr('rcSheets.col.bottom'), `${tr('rcSheets.col.top')} ${req} (cm²)`, tr('rcSheets.col.top'),
    tr('rcSheets.col.stirrups'), tr('rcSheets.col.torsionLong'), ratio, governs, status,
  ]];
  for (const r of rows.beam) {
    const d = r.demand;
    beams.push([safeText(r.name), safeText(r.level ?? ''), cm(r.b), cm(r.h), r2(r.length),
      r2(Math.max(d.start.pos.value, d.span.pos.value, d.end.pos.value)), r2(Math.max(d.start.neg.value, d.span.neg.value, d.end.neg.value, d.negAny.value)), r2(d.vu.value), r2(d.tu.value),
      r2(r.req.bottom), `${groupsLabel(r.adopted.bottom)} (${r2(groupsArea(r.adopted.bottom))})`, r2(r.req.top), `${groupsLabel(r.adopted.top)} (${r2(groupsArea(r.adopted.top))})`,
      stirrupsLabel(r.adopted.stirrups), sidesLabel(r.adopted.torsionLong, fmtOf), ...decides(r), state(r.status)]);
  }
  const columns: WorkbookSheet['rows'] = [head, [
    name, level, 'b (cm)', 'h (cm)', 'Pu (kN)', `ρ ${req} (%)`, `As ${req} (cm²)`,
    tr('rcSheets.col.bars'), 'As (cm²)', tr('rcSheets.col.ties'), tr('rcSheets.col.crossties'), `${tr('rcSheets.elev.lap')} (cm)`, ratio, governs, status,
  ]];
  for (const r of rows.column) {
    if (r.pier) { columns.push([safeText(r.name), safeText(r.level ?? ''), cm(r.b), cm(r.h), '—', '—', '—', `→ ${safeText(r.pier.name)}`, '—', '—', '—', '—', ...decides(r), state(r.status)]); continue; }
    columns.push([safeText(r.name), safeText(r.level ?? ''), r.demand.round ? `⌀${cm(r.b)}` : cm(r.b), r.demand.round ? '' : cm(r.h), r2(Math.max(0, ...r.demand.cases.map((c) => c.pu))), r2(r.req.rho * 100), r2(r.req.ast),
      columnLabel(r.adopted), r2(r.checks.area), tieLabel(r.adopted), crosstiesText(r.checks.crossties), r.lap ? cm(r.lap.length) : '—', ...decides(r), state(r.status)]);
  }
  const slabs: WorkbookSheet['rows'] = [head, [
    name, level, 'h (cm)', 'Lx (m)', 'Ly (m)',
    ...SLAB_FACES.flatMap((f) => [`${tr(`rcSheets.face.${f}`)} Mu (kN·m/m)`, `${tr(`rcSheets.face.${f}`)} ${req} (cm²/m)`, tr(`rcSheets.face.${f}`)]),
    ratio, governs, status,
  ]];
  for (const r of rows.slab) {
    slabs.push([safeText(r.name), safeText(r.level ?? ''), cm(r.h), r2(r.lx), r2(r.ly),
      ...SLAB_FACES.flatMap((f) => [r2(r.faces[f].mu), r2(r.faces[f].asReq), r.adopted[f].dia ? `${meshLabel(r.adopted[f])} (${r2(meshArea(r.adopted[f]))})` : '—']),
      ...decides(r), state(r.status)]);
  }
  const walls: WorkbookSheet['rows'] = [head, [
    name, level, 'lw (m)', 'hw (m)', 't (cm)', 'Pu max (kN)', 'Mu max (kN·m)', 'Vu max (kN)', `ρl ${req} (%)`, `ρt ${req} (%)`, tr('rcSheets.col.bars'), ratio, governs, status,
  ]];
  for (const r of rows.wall) {
    const k = r.demand.combos;
    walls.push([safeText(r.name), safeText(r.level ?? ''), r2(r.length), r2(r.height), cm(r.thickness),
      k.length ? r2(Math.max(...k.map((x) => x.pu))) : '—', k.length ? r2(Math.max(...k.map((x) => x.mu))) : '—', k.length ? r2(Math.max(...k.map((x) => x.vu))) : '—',
      r3(r.req.rhoL * 100), r3(r.req.rhoT * 100), [wallLabel(r.adopted), ...(r.pier?.columns.filter((c) => c.host).map((c) => `${safeText(c.name)}: ${c.label} · ${tieLabel({ tieDia: c.tieDia, tieSpacing: c.tieSpacing })}`) ?? [])].join(' · '), ...decides(r), state(r.status)]);
  }
  const markedLine = (rows.line ?? []).some((l) => unverified.marked.has(l.key) && !unverified.left.has(l.key));
  const schedule: WorkbookSheet['rows'] = [head, [name, level, tr('rcSheets.line.mark'), tr('rcSheets.line.kind'), tr('rcSheets.col.bars'), tr('rcSheets.line.from'), tr('rcSheets.line.to'), tr('rcSheets.line.length'), 'kg', ...(markedLine ? [tr('rcSheets.bbs.verification')] : [])]];
  const left = (rows.line ?? []).filter((l) => unverified.left.has(l.key));
  if (left.length) schedule.push([tr('rcSheets.bbs.unverified').replace('{names}', () => left.map((l) => safeText(l.name)).join(', '))]);
  for (const l of rows.line ?? []) {
    if (unverified.left.has(l.key)) continue;
    const mark = unverified.marked.has(l.key) ? [tr('rcSheets.fig.unverified')] : [];
    for (const b of [...l.bars, ...sideBarsOf(l)]) schedule.push([safeText(l.name), safeText(l.level ?? ''), b.mark, b.kind === 'side' ? tr('rcSheets.line.kind.side') : `${tr(`rcSheets.line.kind.${b.kind}`)} (${tr(b.face === 'top' ? 'rcSheets.col.top' : 'rcSheets.col.bottom')})`, barsText(b), r2(b.from), r2(b.to), r2(b.length), Math.round(b.weight * 10) / 10, ...mark]);
  }
  const punch: WorkbookSheet['rows'] = [head, [name, level, tr('rcSheets.s.punchPosition'), 'Vu (kN)', 'φVc (kN)', ratio, governs, status]];
  for (const r of rows.punching ?? []) punch.push([safeText(r.name), safeText(r.level ?? ''), r.position === '—' ? '—' : tr(`rcSheets.punchPos.${r.position}`), r2(r.vu), r2(r.phiVc), ...decides(r), state(r.status)]);
  const feet: WorkbookSheet['rows'] = [head, [name, level, tr('rcSheets.foot.kind'), 'B (cm)', 'L (cm)', 'h (cm)', `${tr('rcSheets.foot.founding')} (m)`, 'N (kN)', 'qmax (kPa)', 'qadm (kPa)', tr('rcSheets.foot.mesh.x'), tr('rcSheets.foot.mesh.y'), tr('rcSheets.foot.mesh.top'), tr('rcSheets.foot.dowels'), tr('rcSheets.foot.punching'), tr('rcSheets.foot.piles'), ratio, governs, status]];
  for (const r of rows.footing ?? []) {
    const kind = r.cap ? tr('rcSheets.footKind.pileCap') : r.group ? tr(`rcSheets.footKind.${r.group.kind}`) : r.combined ? tr('rcSheets.footKind.combined') : tr(`rcSheets.footPos.${r.edge?.position ?? 'centred'}`);
    const along = r.combined && r.adopted.top ? { [r.combined.axis]: r.adopted.top } : {}, over: NonNullable<FootingRow['adopted']['tops']> = { ...r.adopted.tops, ...along };
    const tops = r.adopted.tops ? [over.x && `${planAxis('x')} ${meshText(over.x)}`, over.y && `${planAxis('y')} ${meshText(over.y)}`].filter(Boolean).join(' · ') : r.adopted.top ? meshText(r.adopted.top) : '—';
    const dowels = r.group
      ? groupDowelRows(r).map((m) => `${m.name} ${dowelsText(m.row)}${m.row.dowels ? ` · ${cm(m.row.dowels.lap)} cm` : ''}`).join(' / ') || '—'
      : r.adopted.dowels && !r.uncovered ? `${dowelsText(r)}${r.dowels ? ` · ${cm(r.dowels.lap)} cm` : ''}` : '—';
    const piles = r.adopted.piles ? `${r.adopted.piles.at.length} Ø${Math.round(r.adopted.piles.diameter * 100)} · L ${r2(r.adopted.piles.length)} m · ${r.adopted.piles.bars.count} Ø${r.adopted.piles.bars.dia}` : '—';
    const punch = (r.group?.columns ?? []).filter((k) => k.punching?.fix).map((k) => `${safeText(k.name)}: ${k.punching!.fix!.cage ? `${tr('rcSheets.footFig.cage')} ${cageText(k, fmtOf)}` : `${tr('rcSheets.footFig.drop')} ${dropText(k, fmtOf)}`}`).join(' / ') || '—';
    feet.push([safeText(r.name), safeText(r.level ?? ''), kind, cm(r.B), cm(r.L), cm(r.h), r2(r.founding), orDash(r.demand.service?.N), orDash(r.bearing?.qMax), orDash(r.bearing?.allowable),
      meshText(r.adopted.x), meshText(r.adopted.y), tops, dowels, punch, piles, ...decides(r), state(r.status)]);
  }
  const stairs: WorkbookSheet['rows'] = [head, [name, level, tr('rcSheets.stair.col.flight'), 'ℓ (m)', 'h (cm)', 'Mu (kN·m/m)', tr('rcSheets.stair.bars.main'), tr('rcSheets.stair.bars.top'), tr('rcSheets.stair.bars.dist'), ratio, governs, status]];
  const cm1 = (v: number) => Math.round(v * 1000) / 10;
  const stairBar = (b: { dia: number; spacing: number } | undefined) => (b ? `Ø${b.dia} c/${cm1(b.spacing)}` : '—');
  for (const r of rows.stair ?? []) {
    const s = r.demand.spec;
    stairs.push([safeText(r.name), safeText(r.level ?? ''), s.ramp ? `${r2(r.section.run)} × ${r2(r.section.rise)} m` : `${s.steps} × ${cm1(s.riser)}/${cm1(s.tread)}`, r.design ? r2(r.design.geometry.span) : '—', cm(s.waist), r.design ? r2(r.design.mu) : '—',
      stairBar(r.adopted.main), stairBar(r.adopted.top), stairBar(r.adopted.dist), ...decides(r), state(r.status)]);
  }
  const ribs: WorkbookSheet['rows'] = [head, [name, level, 'bw × h · hf · s (cm)', 'n', 'ℓ (m)', 'Mu+ (kN·m)', 'Mu− (kN·m)', 'Vu (kN)', tr('rcSheets.col.bottom'), tr('rcSheets.col.top'), tr('rcSheets.ribs.stirrups'), tr('rcSheets.ribs.toppingCol'), ratio, governs, status]];
  for (const slab of rows.slab) for (const r of slab.ribs ?? []) {
    const d = r.demand, a = r.adopted;
    ribs.push([safeText(r.name), safeText(r.level ?? ''), `${cm(d.bw)} × ${cm(d.h)} · ${cm(d.hf)} · ${cm(d.spacing)}`, d.lines.length, r2(d.span.length), r2(d.mPos.value), r2(d.mNeg.value), r2(d.vu.value),
      `${a.bottom.count} Ø${a.bottom.dia}`, `${a.top.count} Ø${a.top.dia}`, a.stirrups ? `${a.stirrups.legs} Ø${a.stirrups.dia} c/${cm1(a.stirrups.spacing)}` : '—', stairBar(a.topping), ...decides(r), state(r.status)]);
  }
  const lintels: WorkbookSheet['rows'] = [head, [name, level, 'b × h (cm)', 'ℓ (m)', 'Mu (kN·m)', 'Vu (kN)', tr('rcSheets.col.bottom'), tr('rcSheets.col.top'), tr('rcSheets.line.kind.side'), tr('rcSheets.ribs.stirrups'), ratio, governs, status]];
  for (const w of rows.wall) for (const l of w.lintels ?? []) {
    const groups = (g: readonly { count: number; dia: number }[]) => g.filter((x) => x.count > 0).map((x) => `${x.count} Ø${x.dia}`).join(' + ') || '—';
    lintels.push([safeText(l.name), safeText(l.level ?? w.level ?? ''), `${cm(l.demand.b)} × ${cm(l.demand.h)}`, r2(l.demand.length), r2(Math.max(l.demand.span.pos.value, l.demand.negAny.value)), r2(l.demand.vu.value),
      groups(l.adopted.bottom), groups(l.adopted.top), sidesLabel(l.adopted.torsionLong, (v, d = 2) => v.toFixed(d)), `${l.adopted.stirrups.legs} Ø${l.adopted.stirrups.dia} c/${cm1(l.adopted.stirrups.spacing)}`, ...decides(l), state(l.status)]);
  }
  const notice = tr('rcSheets.testingNotice');
  return [
    { name: tr('rcSheets.family.beam'), rows: beams },
    { name: tr('rcSheets.sheet.schedule'), rows: schedule },
    { name: tr('rcSheets.family.column'), rows: columns },
    { name: tr('rcSheets.family.wall'), rows: walls },
    { name: tr('rcSheets.family.slab'), rows: slabs },
    ...((rows.punching ?? []).length ? [{ name: tr('rcSheets.family.punching'), rows: punch }] : []),
    ...((rows.footing ?? []).length ? [{ name: tr('rcSheets.family.footing'), rows: feet }] : []),
    ...((rows.stair ?? []).length ? [{ name: tr('rcSheets.family.stair'), rows: stairs }] : []),
    ...(ribs.length > 2 ? [{ name: tr('rcSheets.g.ribs'), rows: ribs }] : []),
    ...(lintels.length > 2 ? [{ name: tr('rcSheets.sheet.lintels'), rows: lintels }] : []),
    ...(bending?.rows.length ? scheduleSheets(bending, tr, rows.code) : []),
    ...(setting?.length ? [settingOutSheet(setting, tr)] : []),
    ...(bending?.rows.length ? [orderSheet(purchaseOrder({ line: rows.line ?? [], column: rows.column, slab: rows.slab, wall: rows.wall, footing: rows.footing ?? [], stair: rows.stair ?? [] }, bending, rows.levels ?? []), tr)] : []),
  ].map((sheet) => ({ ...sheet, rows: [[...(sheet.rows[0] ?? []), notice], ...sheet.rows.slice(1)] }));
}

/** The purchase order's sheet: each level's concrete, its steel with the waste, kg per m³ and its stock bars by diameter, and the total. */
function orderSheet(o: PurchaseOrder, tr: Tr): WorkbookSheet {
  const dias = o.total.bars.map((b) => b.dia);
  const rows: WorkbookSheet['rows'] = [[tr('rcSheets.order.title'), `${o.stockLength} m · ${Math.round(o.waste * 100)} %`], [tr('rcSheets.col.level'), tr('rcSheets.order.concrete'), 'kg', 'kg/m³', ...dias.map((d) => `Ø${d}`)]];
  for (const l of [...o.levels, o.total]) rows.push([l === o.total ? tr('rcSheets.order.total') : safeText(l.level || '—'), Math.round(l.concrete * 100) / 100, Math.round(l.withWaste), l.ratio === null ? '—' : Math.round(l.ratio), ...dias.map((d) => l.bars.find((b) => b.dia === d)?.stockBars ?? 0)]);
  if (o.total.bars.some((b) => b.coil)) rows.push([tr('rcSheets.order.coil'), '', Math.round(o.total.bars.reduce((t, b) => t + (b.coil ?? 0), 0)), '', ...o.total.bars.map((b) => Math.round(b.coil ?? 0))]);
  for (const u of o.unlapped) rows.push([tr('rcSheets.bbs.unresolvedCuts'), safeText(u.element), `Ø${u.dia}`, Math.round(u.length * 100) / 100]);
  return { name: tr('rcSheets.order.title'), rows };
}

/** The setting out: each column stack's fixed point from the origin and from its nearest axes, and how far its sections move off their axes. */
function settingOutSheet(so: readonly SettingOut[], tr: Tr): WorkbookSheet {
  const m3 = (v: number) => Math.round(v * 1000) / 1000;
  const dirs = planOrder();
  const rows: WorkbookSheet['rows'] = [[tr('rcSheets.setting.title'), tr('rcSheets.setting.note')], [tr('rcSheets.col.name'), tr('rcSheets.fixed.title'), ...dirs.map((d) => `${planAxis(d)} (m)`), ...dirs.flatMap((d) => [tr(d === 'x' ? 'rcSheets.setting.axisX' : 'rcSheets.setting.axisY'), `Δ${planAxis(d)} (m)`]), tr('rcSheets.setting.shift')]];
  for (const r of so) rows.push([safeText(r.name), tr(`rcSheets.fixed.kind.${r.kind}`), ...dirs.map((d) => m3(planValue(d, r[d]))), ...dirs.flatMap((d) => { const a = d === 'x' ? r.axisX : r.axisY; return a ? [a.name, m3(planValue(d, a.d))] : ['—', '—']; }), m3(r.shift)]);
  return { name: tr('rcSheets.setting.title'), rows };
}
