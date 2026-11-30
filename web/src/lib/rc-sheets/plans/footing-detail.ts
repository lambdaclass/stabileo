/**
 * A footing's drawings to scale from its detail (`footingDetail`, as the workspace draws it): the
 * plan with every bar of both bottom layers, the central band and the column; the section along X
 * with the lower layer and its hooks, the other layer's bars cut, and the dowels with their feet,
 * cranked in at 1:6 and lapped with the column's bars; the dimensions; and the footing's bar schedule.
 *
 * Model millimetres, origin at the footing's centroid: x along B, y along L (plan) or up (section).
 */
import type { DrawingInput } from '../../sheets/compose';
import type { Primitive } from '../../sheets/primitives';
import { footingDetail, type FootingDetail, type FootingLayerBars } from '../footing-detail';
import { dowelsText } from '../footing-dowels';
import { footingLabel } from '../footing-row';
import type { FootingRow } from '../footing-types';
import { rulesFor } from '../codes';
import { ownStrapResults, scheduleElements } from '../schedule/pieces';
import { scheduleOf, type ScheduleRow } from '../schedule/schedule';
import type { SheetCode } from '../types';
import { HORM, arm, cm, dim, framed, label, pt, rect, seg, type ArmLayer, type PlanCtx } from './draw';
import { scheduleTables } from './schedule-table';
import { groupPlans } from './footing-group-plans';
import { pileDetail } from '../pile-cap-detail';
import { PILE_COVER, PILE_EMBED } from '../pile-cap';

const K = 1000;

export interface FootingPlanOptions extends PlanCtx { code: SheetCode; group: string }

const layerOf = (dir: 'x' | 'y'): ArmLayer => (dir === 'x' ? 'INFX' : 'INFY');

export function footingPlanPrimitives(det: FootingDetail, o: FootingPlanOptions, row?: FootingRow): Primitive[] {
  const B = det.B * K, L = det.L * K;
  const ps: Primitive[] = [rect(HORM, -B / 2, -L / 2, B / 2, L / 2)];
  for (const l of det.layers) {
    const a = arm(layerOf(l.dir), l.dia);
    for (const p of l.positions) ps.push(l.dir === 'x' ? seg(a, pt(l.from * K, p * K), pt(l.to * K, p * K), l.dia) : seg(a, pt(p * K, l.from * K), pt(p * K, l.to * K), l.dia));
    if (l.band) for (const b of [l.band.lo, l.band.hi]) ps.push(l.dir === 'x' ? seg(HORM, pt(-B / 2, b * K), pt(B / 2, b * K)) : seg(HORM, pt(b * K, -L / 2), pt(b * K, L / 2)));
  }
  for (const t of det.tops) {
    const a = arm(t.dir === 'x' ? 'SUPX' : 'SUPY', t.dia);
    for (const p of t.positions) ps.push(t.dir === 'x' ? seg(a, pt(t.from * K, p * K), pt(t.to * K, p * K), t.dia) : seg(a, pt(p * K, t.from * K), pt(p * K, t.to * K), t.dia));
  }
  for (const c of [det.column, det.second]) if (c) ps.push(rect(HORM, c.x0 * K, c.y0 * K, c.x1 * K, c.y1 * K));
  const ped = row ? pedestalRect(det, row) : null;
  if (ped) ps.push(rect(HORM, ped.x0 * K, ped.y0 * K, ped.x1 * K, ped.y1 * K));
  for (const s of det.straps) {
    ps.push(rect(HORM, s.rect.x0 * K, s.rect.y0 * K, s.rect.x1 * K, s.rect.y1 * K));
    const tip = s.axis === 'x' ? pt((s.toward > 0 ? s.rect.x1 : s.rect.x0) * K, s.rect.y1 * K) : pt(s.rect.x1 * K, (s.toward > 0 ? s.rect.y1 : s.rect.y0) * K);
    ps.push(label(tip, `${s.name || o.tr('rcSheets.footFig.strap')} ${Math.round(s.b * 100)}×${Math.round(s.h * 100)} → ${s.partner}`, 2));
  }
  for (const l of det.lines) {
    const ext = 300;
    ps.push(l.axis === 'x' ? seg(HORM, pt(l.at * K, -L / 2 - ext), pt(l.at * K, L / 2 + ext)) : seg(HORM, pt(-B / 2 - ext, l.at * K), pt(B / 2 + ext, l.at * K)));
    ps.push(label(l.axis === 'x' ? pt(l.at * K, L / 2 + ext) : pt(B / 2 + ext, l.at * K), o.tr('rcSheets.footFig.line'), 2));
  }
  ps.push(dim(pt(-B / 2, -L / 2), pt(B / 2, -L / 2), -6, cm(o.fmt, det.B)), dim(pt(-B / 2, -L / 2), pt(-B / 2, L / 2), 6, cm(o.fmt, det.L)));
  return ps;
}

/** The pedestal's outline in the footing's plan, m: the column's grown evenly to the pedestal's section. */
function pedestalRect(det: FootingDetail, row: FootingRow): { x0: number; x1: number; y0: number; y1: number } | null {
  const c = det.column, p = row.pedestalSection, col = row.demand.column;
  if (!c || !p || !col) return null;
  const gx = (p.b - col.b) / 2, gy = (p.h - col.h) / 2;
  return { x0: c.x0 - gx, x1: c.x1 + gx, y0: c.y0 - gy, y1: c.y1 + gy };
}

export function footingSectionPrimitives(det: FootingDetail, row: FootingRow, o: FootingPlanOptions): Primitive[] {
  const s = o.scale, B = det.B * K, H = det.h * K, lap = (row.dowels?.lap ?? 0) * K;
  const ps: Primitive[] = [rect(HORM, -B / 2, 0, B / 2, H)];
  const over = det.dowels ? (det.dowels.z + det.dowels.rise) * K - H : lap;
  const ped = pedestalRect(det, row), P = Math.min(row.pedestal * K, over + 100);
  for (const c of [det.column, det.second]) if (c) ps.push(rect(HORM, c.x0 * K, H + (c === det.column && ped ? P : 0), c.x1 * K, H + over + 100));
  if (ped && P > 0) ps.push(rect(HORM, ped.x0 * K, H, ped.x1 * K, H + P));
  const isTop = (l: FootingLayerBars) => det.tops.includes(l);
  const leg = (l: FootingLayerBars) => Math.abs(l.shape.pts.find((q) => Math.abs(q[1]) > 1e-9)?.[1] ?? 0) * K * (isTop(l) ? -1 : 1);
  for (const l of [...det.layers, ...det.tops]) {
    const a = arm(isTop(l) ? (l.dir === 'x' ? 'SUPX' : 'SUPY') : layerOf(l.dir), l.dia), z = l.z * K, up = leg(l);
    if (l.dir === 'x') {
      ps.push({ kind: 'polyline', layer: a, points: [...(l.ends[0] ? [pt(l.from * K, z + up)] : []), pt(l.from * K, z), pt(l.to * K, z), ...(l.ends[1] ? [pt(l.to * K, z + up)] : [])], dia: l.dia });
    } else for (const p of l.positions) ps.push({ kind: 'circle', layer: a, c: pt(p * K, z), r: l.dia / 2, fill: true, dia: l.dia });
  }
  for (const ln of det.lines.filter((x) => x.axis === 'x')) ps.push(seg(HORM, pt(ln.at * K, -200), pt(ln.at * K, H + over + 300)));
  const dw = det.dowels;
  if (dw) dw.xs.forEach((x, i) => {
    const side = i === 0 ? -1 : 1;
    ps.push({ kind: 'polyline', layer: arm('LONG', dw.dia), points: (dw.inward[i] ? dw.turned : dw.shape).pts.map(([u, v]) => pt((x + side * u) * K, (dw.z + v) * K)), dia: dw.dia });
  });
  ps.push(dim(pt(-B / 2, 0), pt(B / 2, 0), -6, cm(o.fmt, det.B)), dim(pt(B / 2, 0), pt(B / 2, H), -6, cm(o.fmt, det.h)));
  if (dw && lap > 0) {
    const x = (dw.xs[1]! - dw.offset) * K, from = (dw.z + dw.crankAt) * K;
    ps.push(dim(pt(x, from), pt(x, from + lap), -4, o.tr('rcSheets.elev.lapLength', { l: cm(o.fmt, row.dowels!.lap) })));
    if (dw.offset > 0) ps.push(label(pt(x, from - 40), o.tr('rcSheets.footFig.crank', { off: o.fmt(dw.offset * 100, 1) }), 2));
  }
  const notes = [
    footingLabel(row.adopted),
    ...(row.adopted.dowels ? [`${o.tr('rcSheets.foot.dowels')}: ${dowelsText(row)}`] : []),
    `${o.tr('rcSheets.footFig.cover')}: ${o.fmt(det.cover * 100, 1)} cm`,
    `${o.tr('rcSheets.foot.founding')}: z = ${o.fmt(row.founding, 2)} m${row.pedestal > 1e-3 ? ` · ${o.tr('rcSheets.foot.pedestal')} ${o.fmt(row.pedestal * 100, 0)} cm` : ''}`,
  ];
  notes.forEach((n, i) => ps.push(label(pt(-B / 2, -(14 + i * 4) * s), n, 2.2)));
  return ps;
}

export function footingScheduleRows(row: FootingRow, code: SheetCode): ScheduleRow[] {
  const el = scheduleElements({ line: [], column: [], slab: [], wall: [], footing: [row] }, { code, slabCover: 0.02 });
  return scheduleOf(el, { code, scope: 'element' }).rows;
}

const scheduleLayer = (r: ScheduleRow): ArmLayer => (r.kind === 'footingX' ? 'INFX' : r.kind === 'footingY' ? 'INFY' : r.kind === 'footingTop' ? 'SUPX' : r.kind === 'pileHoop' ? 'EST' : 'LONG');

/** A pile cap's piles: each a circle in plan, named with their bars, and in the section a stretch of each below the cap with its bars and hoops. */
function pilePrimitives(row: FootingRow, o: FootingPlanOptions): { plan: Primitive[]; section: Primitive[] } {
  const p = pileDetail(row, rulesFor(o.code).bends);
  if (!p) return { plan: [], section: [] };
  const D = p.diameter * K, show = Math.min(p.length, 1.5) * K, a = row.adopted.piles!;
  const text = `${o.tr('rcSheets.footFig.piles')}: ${p.piles.length} Ø${o.fmt(p.diameter * 100, 0)} · L = ${o.fmt(p.length, 1)} m · ${a.bars.count} Ø${a.bars.dia} · eØ${a.hoop.dia} c/${o.fmt(a.hoop.spacing * 100, Number.isInteger(Math.round(a.hoop.spacing * 1000) / 10) ? 0 : 1)}`;
  const plan: Primitive[] = p.piles.map((q) => ({ kind: 'circle', layer: HORM, c: pt(q.x * K, q.y * K), r: D / 2 }));
  plan.push(label(pt(-row.B * K / 2, (row.L / 2) * K + 200), text, 2));
  const section: Primitive[] = [];
  for (const x of [...new Set(p.piles.map((q) => Math.round(q.x * 1000)))]) {
    section.push(rect(HORM, x - D / 2, -show, x + D / 2, PILE_EMBED * K));
    for (const [bx] of p.bar.ring.filter(([, by]) => by >= -1e-9)) section.push(seg(arm('LONG', p.bar.dia), pt(x + bx * K, -show), pt(x + bx * K, (row.h - row.cover) * K), p.bar.dia));
    for (const z of p.hoop.zs.filter((z) => z * K > -show)) section.push(seg(arm('EST', p.hoop.dia), pt(x - D / 2 + PILE_COVER * K, z * K), pt(x + D / 2 - PILE_COVER * K, z * K), p.hoop.dia));
  }
  return { plan, section };
}

export const footingDrawn = (row: FootingRow): boolean => row.B > 0 && (!row.uncovered || ownStrapResults(row, [row]).length > 0);

export function footingPlans(row: FootingRow, o: FootingPlanOptions): DrawingInput[] {
  if (!footingDrawn(row)) return [];
  if (row.group) return groupPlans(row, o);
  const det = footingDetail(row, rulesFor(o.code).bends), piles = pilePrimitives(row, o);
  return [
    framed(`${row.key}:plan`, `${o.tr('rcSheets.footFig.title', { name: row.name })} · ${o.tr('rcSheets.footFig.plan')}`, [...footingPlanPrimitives(det, o, row), ...piles.plan], o.scale, o.group),
    ...(row.uncovered ? [] : [framed(`${row.key}:sec`, `${row.name} · ${o.tr('rcSheets.footFig.section')}`, [...footingSectionPrimitives(det, row, o), ...piles.section], o.scale, o.group)]),
    ...scheduleTables(row.key, o.tr('rcSheets.plans.schedule', { name: row.name }), footingScheduleRows(row, o.code), scheduleLayer, o, o.group),
  ];
}
