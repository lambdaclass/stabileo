/**
 * A level's slab bars in plan to scale, one drawing per face: the panels, beams and columns, one
 * bar of each package with its legs folded onto the plan (`planDrawing`, as the workspace draws
 * them, at true size), its distribution line, mark and label, how far each top bar reaches past
 * the support faces, and the panels dimensioned both ways; then the level's bar schedule.
 *
 * Model millimetres in the level's own coordinates.
 */
import { offAlong, type OffLine } from '../plan-support';
import type { DrawingInput } from '../../sheets/compose';
import type { Primitive } from '../../sheets/primitives';
import { planDrawing, type LevelPlan, type PlanBarDrawing, type PlanLayer, type SlabPackage } from '../slab-plan';
import { legLabelBox, placePlanLabels, type Box } from '../slab-plan-labels';
import { jointPoint, punchingLegs } from '../punching-bars';
import type { PunchingRow } from '../punching-row';
import { scheduleElements } from '../schedule/pieces';
import { scheduleOf, type ScheduleRow } from '../schedule/schedule';
import type { SheetCode } from '../types';
import { HORM, REPARTO, arm, cm, dim, framed, label, pt, rect, seg, type ArmLayer, type PlanCtx } from './draw';
import { bandOutline, type Pt } from '../structure-plan';
import { joinBands, slabEdges } from './plan-lines';
import { scheduleTables } from './schedule-table';

const K = 1000, REACH_MM = 5;

export interface SlabPlanOptions extends PlanCtx { code: SheetCode; slabCover: number; group: string }

export const packageLayer = (pk: Pick<SlabPackage, 'layer' | 'dir'>): ArmLayer => `${pk.layer === 'top' ? 'SUP' : 'INF'}${pk.dir.toUpperCase()}` as ArmLayer;

const NAME_MM = 2.2;

/** A panel's name inside its upper left corner, clear of the column and the beams that meet there. */
function panelName(plan: LevelPlan, p: LevelPlan['panels'][number], c: PlanCtx): Box & { text: string } {
  const near = (x: number, y: number) => Math.abs(x - p.rect.x0) < 0.05 && Math.abs(y - p.rect.y1) < 0.05;
  const past = (half: number, m: OffLine) => half + Math.max(Math.abs(offAlong(m, 'x')), Math.abs(offAlong(m, 'y')));
  const inset = Math.max(0, ...plan.beams.map((b) => past(b.b / 2, b)), ...plan.columns.filter((k) => near(k.x, k.y)).map((k) => past(Math.max(k.b, k.h) / 2, k)));
  const text = `${p.name} · h=${cm(c.fmt, p.h)}`, h = (NAME_MM * c.scale) / K, gap = (1.5 * c.scale) / K;
  const x0 = p.rect.x0 + inset + gap, y1 = p.rect.y1 - inset - gap;
  return { x0, y0: y1 - h, x1: x0 + text.length * h * 0.6, y1, text };
}

const beamBands = (plan: LevelPlan) => joinBands(plan.beams.map((b) => {
  const x = offAlong(b, 'x'), y = offAlong(b, 'y');
  return { a: [b.x1 + x, b.y1 + y], b: [b.x2 + x, b.y2 + y], width: b.b };
}));

function frame(plan: LevelPlan, c: PlanCtx): Primitive[] {
  const ps: Primitive[] = [];
  for (const p of plan.panels) {
    const n = panelName(plan, p, c);
    ps.push(label(pt(n.x0 * K, n.y0 * K), n.text, NAME_MM));
  }
  const bands = beamBands(plan);
  for (const [a, b] of slabEdges(plan.panels.map((p) => p.rect), bands)) ps.push(seg(HORM, pt(a[0] * K, a[1] * K), pt(b[0] * K, b[1] * K)));
  for (const b of bands) ps.push({ kind: 'polyline', layer: HORM, closed: true, points: bandOutline(b.a, b.b, b.width).map(([x, y]) => pt(x * K, y * K)) });
  for (const k of plan.columns) {
    const x = k.x + offAlong(k, 'x'), y = k.y + offAlong(k, 'y');
    ps.push({ ...rect(HORM, (x - k.b / 2) * K, (y - k.h / 2) * K, (x + k.b / 2) * K, (y + k.h / 2) * K), fill: true } as Primitive);
  }
  const xs = [...new Set(plan.panels.flatMap((p) => [p.rect.x0, p.rect.x1]).map((v) => Math.round(v * K)))].sort((a, b) => a - b);
  const ys = [...new Set(plan.panels.flatMap((p) => [p.rect.y0, p.rect.y1]).map((v) => Math.round(v * K)))].sort((a, b) => a - b);
  if (xs.length && ys.length) {
    const y0 = ys[0]!, x0 = xs[0]!;
    for (let i = 1; i < xs.length; i++) ps.push(dim(pt(xs[i - 1]!, y0), pt(xs[i]!, y0), -10, c.fmt((xs[i]! - xs[i - 1]!) / K, 2)));
    for (let i = 1; i < ys.length; i++) ps.push(dim(pt(x0, ys[i - 1]!), pt(x0, ys[i]!), 10, c.fmt((ys[i]! - ys[i - 1]!) / K, 2)));
    if (xs.length > 2) ps.push(dim(pt(x0, y0), pt(xs[xs.length - 1]!, y0), -18, c.fmt((xs[xs.length - 1]! - x0) / K, 2)));
    if (ys.length > 2) ps.push(dim(pt(x0, y0), pt(x0, ys[ys.length - 1]!), 18, c.fmt((ys[ys.length - 1]! - y0) / K, 2)));
  }
  return ps;
}

/** How far a top bar runs past each support face, dimensioned beside the bar, with the room each figure takes, m. */
function reachDims(pk: SlabPackage, b: PlanBarDrawing, c: PlanCtx): Array<{ dim: Primitive; box: Box }> {
  if (pk.layer !== 'top') return [];
  const along = pk.dir === 'x', across = along ? b.pts[1]![1] : b.pts[1]![0], h = (2.5 * c.scale) / K, off = (REACH_MM * c.scale) / K;
  return pk.reach.flatMap((r) => {
    const end = [pk.from, pk.to].reduce((p, q) => (Math.abs(Math.abs(q - r.at) - r.length) < Math.abs(Math.abs(p - r.at) - r.length) ? q : p));
    const u = Math.min(r.at, end), v = Math.max(r.at, end), text = cm(c.fmt, v - u);
    if (v - u < 1e-3) return [];
    const w = text.length * h * 0.6, m = (u + v) / 2, line = across - off;
    return [along
      ? { dim: dim(pt(u * K, across * K), pt(v * K, across * K), -REACH_MM, text), box: { x0: m - w / 2, y0: line, x1: m + w / 2, y1: line + 1.6 * h } }
      : { dim: dim(pt(across * K, u * K), pt(across * K, v * K), REACH_MM, text), box: { x0: line - 1.6 * h, y0: m - w / 2, x1: line, y1: m + w / 2 } }];
  });
}

export function slabLayerPrimitives(plan: LevelPlan, layer: PlanLayer, c: PlanCtx): Primitive[] {
  const s = c.scale, ps = frame(plan, c);
  const byId = new Map(plan.packages.map((p) => [p.id, p]));
  const bars = planDrawing(plan, { bottom: layer === 'bottom', top: layer === 'top', base: layer === 'bottom' }, c.fmt, 1);
  const size = { char: (1.5 * s) / K, height: (2.5 * s) / K, gap: (1.2 * s) / K, legChar: (1.2 * s) / K, legHeight: (2 * s) / K };
  const places = placePlanLabels(bars, (b) => `${b.mark} · ${b.label}`, (m) => cm(c.fmt, m), size, [...plan.panels.map((p) => panelName(plan, p, c)), ...bars.flatMap((b) => reachDims(byId.get(b.id)!, b, c).map((r) => r.box))],
    beamBands(plan).flatMap((b) => { const o = bandOutline(b.a, b.b, b.width); return o.map((q, i) => [q, o[(i + 1) % o.length]!] as [Pt, Pt]); }));
  for (const b of bars) {
    const pk = byId.get(b.id)!, L = arm(packageLayer(pk), pk.bars.dia), dia = pk.bars.dia;
    ps.push({ kind: 'polyline', layer: L, points: b.pts.map(([x, y]) => pt(x * K, y * K)), dia });
    const [a, e] = b.band.map(([x, y]) => pt(x * K, y * K)) as [ReturnType<typeof pt>, ReturnType<typeof pt>];
    ps.push(seg(REPARTO, a, e));
    const tick = 1.5 * s, along = pk.dir === 'x';
    for (const q of [a, e]) ps.push(seg(L, pt(q.x - (along ? tick : 0), q.y - (along ? 0 : tick)), pt(q.x + (along ? tick : 0), q.y + (along ? 0 : tick)), dia));
    const main = b.legs.reduce((m, l, j) => (l.length > b.legs[m]!.length ? j : m), 0);
    b.legs.forEach((l, j) => {
      if (j === main) return;
      const lb = legLabelBox(l, cm(c.fmt, l.length), size);
      ps.push(label(pt(lb.at[0] * K, lb.at[1] * K), cm(c.fmt, l.length), 2, lb.anchor === 'middle' ? 'center' : lb.anchor === 'start' ? 'left' : 'right'));
    });
    const at = places.get(b.id)?.at ?? b.at;
    ps.push(along ? label(pt(at[0] * K, at[1] * K), `${b.mark} · ${b.label}`, 2.5, 'center') : label(pt(at[0] * K, at[1] * K), `${b.mark} · ${b.label}`, 2.5, 'center', 90));
    ps.push(...reachDims(pk, b, c).map((r) => r.dim));
  }
  return ps;
}

export function stirredJoints(level: string, punching: readonly PunchingRow[]): PunchingRow[] {
  return punching.filter((r) => r.level === level && !!r.figure && punchingLegs(r.figure).length > 0);
}

function punchingPrimitives(joints: readonly PunchingRow[], c: PlanCtx): Primitive[] {
  const ps: Primitive[] = [];
  for (const r of joints) {
    const fig = r.figure!, dia = fig.reinforcement!.legDiameter, L = arm('EST', dia), at = r.demand.joint.centre ?? r.demand.joint.at;
    const legs = punchingLegs(fig), stand = legs.map((l) => jointPoint(r.demand.joint, l));
    for (const [x, y] of stand) ps.push({ kind: 'circle', layer: L, c: pt(x * K, y * K), r: dia / 2, fill: true, dia });
    const reach = Math.max(...legs.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))));
    ps.push(label(pt((at.x + reach) * K + 2 * c.scale, (at.y + reach) * K + 2 * c.scale), `${r.name} · ${legs.length} Ø${dia}`, 2.2));
  }
  return ps;
}

export function slabScheduleRows(plan: LevelPlan, code: SheetCode, slabCover: number, punching: readonly PunchingRow[] = []): ScheduleRow[] {
  return scheduleOf(scheduleElements({ line: [], column: [], slab: [], wall: [], slabPlan: [plan], punching: stirredJoints(plan.level, punching) }, { code, slabCover }), { code, scope: 'element' }).rows;
}

export function slabLevelPlans(plan: LevelPlan, o: SlabPlanOptions, punching: readonly PunchingRow[] = []): DrawingInput[] {
  const out: DrawingInput[] = [];
  const joints = stirredJoints(plan.level, punching);
  for (const layer of ['bottom', 'top'] as const) {
    const stirrups = layer === 'top' ? punchingPrimitives(joints, o) : [];
    if (!stirrups.length && !plan.packages.some((p) => p.layer === layer && (!p.base || layer === 'bottom'))) continue;
    const title = o.tr('rcSheets.plans.slabLayer', { level: plan.level || '—', layer: o.tr(layer === 'top' ? 'rcSheets.planFig.top' : 'rcSheets.planFig.bottom') });
    out.push(framed(`slabplan:${plan.level}:${layer}`, title, [...slabLayerPrimitives(plan, layer, o), ...stirrups], o.scale, o.group));
  }
  const byMark = new Map(plan.packages.map((p) => [p.mark, p]));
  out.push(...scheduleTables(`slabplan:${plan.level}`, o.tr('rcSheets.plans.schedule', { name: plan.level || '—' }), slabScheduleRows(plan, o.code, o.slabCover, joints), (r) => (r.family === 'punching' ? 'EST' : byMark.get(r.mark) ? packageLayer(byMark.get(r.mark)!) : 'INFX'), o, o.group));
  return out;
}
