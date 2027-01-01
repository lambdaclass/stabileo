/**
 * A level's beams, columns or walls in plan to scale, as the workspace draws them: the slab
 * outlines, the grid's axes dimensioned axis to axis and overall along their ends, each element's
 * outline, a tick across a beam where its bars are lapped, and its label placed clear of the others,
 * its name without the level the plan is of (a wall's bars are in its detail, its label its thickness).
 * Model millimetres in the level's own coordinates.
 */
import { planShown } from '../../axes/plan-names';
import { fixedSymbol, type SettingOut } from '../fixed-points';
import type { DrawingInput } from '../../sheets/compose';
import type { Primitive } from '../../sheets/primitives';
import { bandOutline, itemPoints, type PlanAxisLine, type PlanItem, type Pt, type StructurePlan } from '../structure-plan';
import { joinBands, slabEdges } from './plan-lines';
import { placeStructureLabels } from '../structure-plan-labels';
import { EJES, HORM, arm, bubble, cm, dim, framed, label, pt, seg, type PlanCtx } from './draw';

const K = 1000, TEXT_MM = 2.5, BUBBLE_MM = 2.6, OVERRUN = 0.6;

/** A column the plan's level stands on, m. */
export interface ColumnFoot { x: number; y: number; b: number; h: number }

export interface StructurePlanOptions extends PlanCtx { group: string }

const poly = (p: readonly Pt[], fill = false): Primitive => ({ kind: 'polyline', layer: HORM, closed: true, points: p.map(([x, y]) => pt(x * K, y * K)), fill });

/** The fixed point's symbol's radius in plan, m. */
export const FIXED_SYMBOL_M = 0.06;

/** Lines through the columns, or the beams' ends where none are drawn, one per position each way: what a plan without a grid is dimensioned to. */
export function memberLines(plan: StructurePlan, under: readonly ColumnFoot[]): PlanAxisLine[] {
  const cols: Pt[] = [...under.map((k) => [k.x, k.y] as Pt), ...plan.items.flatMap((it) => (it.kind === 'column' ? [it.fixed?.at ?? it.at] : []))];
  const pts = cols.length ? cols : plan.items.flatMap((it) => (it.kind === 'beam' ? it.spans.flatMap((s) => [s.a, s.b]) : []));
  const at = (k: 0 | 1) => [...new Set(pts.map((p) => Math.round(p[k] * K)))].sort((a, b) => a - b).map((v) => v / K);
  const { x0, y0, x1, y1 } = plan.bounds;
  return [...at(0).map((x) => ({ name: '', a: [x, y0 - OVERRUN] as Pt, b: [x, y1 + OVERRUN] as Pt })), ...at(1).map((y) => ({ name: '', a: [x0 - OVERRUN, y] as Pt, b: [x1 + OVERRUN, y] as Pt }))];
}

export function structurePlanPrimitives(drawn: StructurePlan, c: PlanCtx, under: readonly ColumnFoot[] = []): Primitive[] {
  const plan: StructurePlan = drawn.axes.length ? drawn : { ...drawn, axes: memberLines(drawn, under) };
  const s = c.scale, ps: Primitive[] = [];
  const bands = plan.items.flatMap((it) => (it.kind === 'beam' ? it.spans : []));
  for (const [p, q] of slabEdges(plan.slabs, bands, plan.family !== 'beam')) ps.push(seg(HORM, pt(p[0] * K, p[1] * K), pt(q[0] * K, q[1] * K)));
  const ends = plan.axes.flatMap((a) => [a.a, a.b].map((p) => ({ name: a.name, at: p })));
  for (const a of plan.axes) ps.push(seg(EJES, pt(a.a[0] * K, a.a[1] * K), pt(a.b[0] * K, a.b[1] * K)));
  for (const e of ends) if (e.name) ps.push(...bubble(pt(e.at[0] * K, e.at[1] * K), e.name, s));
  ps.push(...axisChains(plan, c));
  for (const it of plan.items) {
    if (it.kind === 'beam') {
      for (const sp of joinBands(it.spans)) ps.push(poly(bandOutline(sp.a, sp.b, sp.width)));
      for (const [p, q] of it.splices) ps.push(seg(HORM, pt(p[0] * K, p[1] * K), pt(q[0] * K, q[1] * K)));
    } else ps.push(poly(it.outline, it.kind === 'wall'));
    if (it.kind === 'column') for (const b of it.rebars) ps.push({ kind: 'circle', layer: arm('LONG', b.dia), c: pt(b.at[0] * K, b.at[1] * K), r: b.dia / 2, dia: b.dia });
    if (it.kind === 'column' && it.fixed) {
      const sym = fixedSymbol(it.fixed, FIXED_SYMBOL_M);
      ps.push(sym.kind === 'circle' ? { kind: 'circle', layer: EJES, c: pt(sym.c[0] * K, sym.c[1] * K), r: sym.r * K } : { kind: 'arc', layer: EJES, c: pt(sym.c[0] * K, sym.c[1] * K), r: sym.r * K, start: sym.start, end: sym.end });
    }
  }
  for (const k of under) ps.push(poly([[k.x - k.b / 2, k.y - k.h / 2], [k.x + k.b / 2, k.y - k.h / 2], [k.x + k.b / 2, k.y + k.h / 2], [k.x - k.b / 2, k.y + k.h / 2]], true));
  const name = (n: string) => (plan.level ? n.replace(` · ${plan.level}`, '') : n);
  const own = (it: PlanItem) => (it.kind === 'wall' ? `${name(it.name)} · e=${cm(c.fmt, it.thickness)}` : it.bars ? `${name(it.name)} · ${it.bars}` : name(it.name));
  const text = (it: PlanItem) => (it.notVerified ? `${own(it)} · ${c.tr('rcSheets.fig.unverified')}` : own(it));
  const h = (TEXT_MM * s) / K, r = (BUBBLE_MM * s) / K;
  const places = placeStructureLabels(plan.items, text, { char: 0.6 * h, height: h, gap: (1.2 * s) / K }, {
    lines: plan.axes.map((a) => [a.a, a.b] as [Pt, Pt]),
    boxes: ends.filter((e) => e.name).map((e) => ({ x0: e.at[0] - r, y0: e.at[1] - r, x1: e.at[0] + r, y1: e.at[1] + r })),
  });
  for (const it of plan.items) {
    const p = places.get(it.key);
    if (!p) continue;
    const t = (p.rot * Math.PI) / 180, base: Pt = [p.at[0] + Math.sin(t) * h / 2, p.at[1] - Math.cos(t) * h / 2];
    ps.push(label(pt(base[0] * K, base[1] * K), text(it), TEXT_MM, 'center', p.rot));
  }
  return ps;
}

/** The axes running each way dimensioned one to the next and end to end, beyond their bubbles at the low ends. */
function axisChains(plan: StructurePlan, c: PlanCtx): Primitive[] {
  const out: Primitive[] = [];
  const slabEnds = (vertical: boolean) => {
    const at = plan.slabs.flatMap((r) => (vertical ? [r.x0, r.x1] : [r.y0, r.y1]));
    return at.length ? [Math.min(...at), Math.max(...at)].map((v) => ({ at: v, end: Infinity })) : [];
  };
  const along = (vertical: boolean) => {
    const ax = plan.axes.filter((a) => (vertical ? Math.abs(a.a[0] - a.b[0]) < 1e-9 : Math.abs(a.a[1] - a.b[1]) < 1e-9))
      .map((a) => ({ at: vertical ? a.a[0] : a.a[1], end: vertical ? Math.min(a.a[1], a.b[1]) : Math.min(a.a[0], a.b[0]) }))
      .concat(slabEnds(vertical))
      .sort((p, q) => p.at - q.at).filter((a, i, all) => i === 0 || a.at - all[i - 1]!.at > 1e-3);
    if (ax.length < 2) return;
    const drawn = ax.map((a) => a.end).filter(Number.isFinite), base = (drawn.length ? Math.min(...drawn) : (vertical ? plan.bounds.y0 : plan.bounds.x0) - OVERRUN) * K;
    const P = (v: number) => (vertical ? pt(v * K, base) : pt(base, v * K));
    const near = vertical ? -(BUBBLE_MM + 5) : BUBBLE_MM + 5, far = vertical ? near - 7 : near + 7;
    for (let i = 1; i < ax.length; i++) out.push(dim(P(ax[i - 1]!.at), P(ax[i]!.at), near, cm(c.fmt, ax[i]!.at - ax[i - 1]!.at)));
    if (ax.length > 2) out.push(dim(P(ax[0]!.at), P(ax[ax.length - 1]!.at), far, cm(c.fmt, ax[ax.length - 1]!.at - ax[0]!.at)));
  };
  along(true);
  along(false);
  return out;
}

export function structurePlanDrawing(plan: StructurePlan, o: StructurePlanOptions, under: readonly ColumnFoot[] = []): DrawingInput {
  const title = o.tr('rcSheets.structPlan.title', { family: o.tr(plan.family === 'vertical' ? 'rcSheets.tab.vertical' : `rcSheets.family.${plan.family}`), level: plan.level || '—' });
  return framed(`structplan:${plan.family}:${plan.level}`, title, structurePlanPrimitives(plan, o, under), o.scale, o.group);
}

/** The setting out: the lowest level's columns over the axes, each fixed point with its symbol and its coordinates from the origin. */
export function settingOutDrawing(plan: StructurePlan, so: readonly SettingOut[], o: StructurePlanOptions): DrawingInput {
  const ps = structurePlanPrimitives({ ...plan, items: plan.items.filter((it) => it.kind === 'column'), slabs: [] }, o).filter((p) => p.kind !== 'text' || !plan.items.some((it) => p.text.startsWith(`${it.name} ·`)));
  const half = (r: SettingOut) => { const it = plan.items.find((q) => q.kind === 'column' && q.fixed?.stack === r.stack); return it ? Math.max(...itemPoints(it).map(([x, y]) => Math.max(x - r.x, y - r.y))) * K : 0; };
  for (const r of so) ps.push(label(pt(r.x * K + half(r) + o.scale, r.y * K + half(r) + o.scale), `${r.name} (${planShown(r).map((v) => o.fmt(v, 3)).join('; ')})`, TEXT_MM));
  return framed(`setting:${plan.level}`, `${o.tr('rcSheets.setting.title')} · ${plan.level || '—'}`, ps, o.scale, o.group);
}
