/**
 * A wall's drawings to scale from its detail (`wallDetail`, as the workspace draws it): the
 * elevation of one face with its verticals, horizontals, edge U-bars, boundary ties and cross
 * ties, and over a footing the dowels lapped with its verticals; the horizontal section with every bar, the U-bars or hooks closing the edges and the
 * boundary hoops; length, height and thickness dimensioned; the notes; and the bar schedule.
 *
 * Model millimetres: x along the wall from its left end, y up (elevation) or across (section).
 */
import type { DrawingInput } from '../../sheets/compose';
import type { Primitive } from '../../sheets/primitives';
import { columnTag, firstLevel, wallDetail, wallLevels, wallUBarX } from '../wall-detail';
import { wallLabel, type WallRow } from '../wall-row';
import { scheduleElements, wallAbove, wallDowel, wallHookTurn, wallHorizontalShapes, wallVerticalPieces } from '../schedule/pieces';
import { wallJoint } from '../wall-joint';
import { CRANK_SLOPE } from '../column-stack';
import { rulesFor } from '../codes';
import { scheduleOf, type ScheduleRow } from '../schedule/schedule';
import type { SheetCode } from '../types';
import { HORM, arm, cm, dim, framed, label, pt, rect, seg, type ArmLayer, type PlanCtx } from './draw';
import { scheduleTables } from './schedule-table';

const K = 1000, FOOT = 0.35, FOOT_OUT = 300;

export interface WallPlanOptions extends PlanCtx { code: SheetCode; group: string }

export function wallElevationPrimitives(row: WallRow, o: WallPlanOptions, all: readonly WallRow[]): Primitive[] {
  const d = wallDetail(row, o.code), s = o.scale, L = d.length * K, H = row.height * K, cov = d.cover * K;
  const ps: Primitive[] = [rect(HORM, 0, 0, L, H)];
  const y0 = Math.min(...d.verticals.map((v) => v.y));
  const clear = 6 + Math.max(0, ...d.columns.flatMap((c) => c.outline.map((q) => -q.x * K))) / s;
  const face = d.verticals.filter((q) => Math.abs(q.y - y0) < 1e-6);
  const up = wallAbove(all, row), joint = up ? wallJoint(row, up, o.code) : null, bends = rulesFor(o.code).bends;
  const laps: Array<{ x: number; lap: number; from: number }> = [], butted = !!up?.laps?.coupled;
  const coupler = (x: number, y: number, dia: number, layer: string) => ps.push(seg(layer, pt(x, y - 1.5 * dia), pt(x, y + 1.5 * dia), 2 * dia));
  d.verticals.forEach((v, i) => {
    if (Math.abs(v.y - y0) >= 1e-6) return;
    const layer = arm(v.boundary ? 'BORDE' : 'VERT', v.dia), x = v.x * K, at = joint?.bars[i], z0 = (v.rise ?? 0) * K;
    if (!up || !at) return void ps.push(seg(layer, pt(x, z0), pt(x, H), v.dia));
    if (at.mate === null) return void ps.push(seg(layer, pt(x, z0), pt(x, H - cov), v.dia));
    const { reach, crank } = wallVerticalPieces(row, up, v.dia, v.boundary, d.horizontals.dia, bends, at, v.rise);
    const top = x + at.offset[0] * K, z1 = H + (at.rise ?? 0) * K, l = reach * K, run = (crank * K) / CRANK_SLOPE;
    if (crank > 1e-6) ps.push(seg(layer, pt(x, z0), pt(x, z1 - run), v.dia), seg(layer, pt(x, z1 - run), pt(top, z1), v.dia), seg(layer, pt(top, z1), pt(top, z1 + l), v.dia));
    else ps.push(seg(layer, pt(x, z0), pt(x, z1 + l), v.dia));
    if (butted) coupler(top, z1, v.dia, layer);
    laps.push({ x: top, lap: l, from: z1 });
  });
  for (const dw of joint?.dowels ?? []) {
    if (Math.abs(dw.at[1] - y0) > dw.dia / K + 1e-6) continue;
    const { lap, reach } = wallDowel(row, up!, dw.dia, d.horizontals.dia, bends, dw.rise);
    ps.push(seg(arm('LONG', dw.dia), pt(dw.at[0] * K, H - lap * K), pt(dw.at[0] * K, H + reach * K), dw.dia));
  }
  const first = laps.reduce<(typeof laps)[number] | undefined>((w, v) => (!w || v.x < w.x ? v : w), undefined);
  if (first && first.lap > 0) ps.push(dim(pt(first.x, first.from), pt(first.x, first.from + first.lap), clear + first.x / s, o.tr('rcSheets.elev.lapLength', { l: cm(o.fmt, first.lap / K) })));
  if (row.onFooting) {
    const foot = FOOT * K;
    const footLap = (dia: number) => (row.laps?.coupled ? 0 : (row.vLaps?.find((x) => x.dia === dia)?.lap ?? 0) * K);
    ps.push(rect(HORM, -FOOT_OUT, -foot, L + FOOT_OUT, 0));
    for (const v of face) {
      const x = v.x * K + (row.laps?.coupled ? 0 : v.dia), z0 = (v.rise ?? 0) * K;
      ps.push(seg(arm('LONG', v.dia), pt(x, -foot + cov), pt(x, Math.min(H, z0 + footLap(v.dia))), v.dia));
      if (row.laps?.coupled) coupler(x, z0, v.dia, arm('LONG', v.dia));
    }
    const f0 = face[0];
    if (f0) {
      const lap = footLap(f0.dia), z0 = (f0.rise ?? 0) * K;
      if (lap > 0) ps.push(dim(pt(f0.x * K, z0), pt(f0.x * K, Math.min(H, z0 + lap)), clear + (f0.x * K) / s, o.tr('rcSheets.elev.lapLength', { l: cm(o.fmt, lap / K) })));
      ps.push(label(pt(L / 2, -foot / 2), o.tr('rcSheets.elev.footDowels', { off: o.fmt(f0.dia / 10, 1) }), 2.2));
    }
  }
  const hd = d.horizontals.dia, levels = wallLevels(row.height, d.horizontals.spacing, Infinity, firstLevel(row, d.horizontals.spacing));
  const hooked = d.ends.kind === 'hook' ? wallHorizontalShapes(row, d, rulesFor(o.code).bends).horizontal : null;
  for (const y of levels) ps.push(hooked ? { kind: 'polyline', layer: arm('HOR', hd), points: hooked.pts.map(([u, w]) => pt(cov + u * K, (y + wallHookTurn(row, up, hooked, y) * w) * K)), dia: hd } : seg(arm('HOR', hd), pt(cov, y * K), pt(L - cov, y * K), hd));
  if (d.ends.kind === 'ubar') {
    const lift = 0.6 * s;
    for (const y of levels) for (const end of [0, 1]) {
      const station = y * K + lift;
      ps.push(seg(arm('HOR', hd), pt(wallUBarX(d, end, 0) * K, station), pt(wallUBarX(d, end, d.ends.lap) * K, station), hd));
    }
  }
  const t = d.boundary?.ties;
  if (t && d.boundary) for (const y of wallLevels(row.height, t.spacing, Infinity, firstLevel(row, t.spacing))) {
    const bl = d.boundary.length * K;
    ps.push(seg(arm('EST', t.dia), pt(cov, y * K), pt(bl, y * K), t.dia), seg(arm('EST', t.dia), pt(L - bl, y * K), pt(L - cov, y * K), t.dia));
  }
  if (d.crossTies) for (const y of wallLevels(row.height, d.crossTies.up, Infinity, firstLevel(row, d.crossTies.up))) for (const x of wallLevels(d.length, d.crossTies.along)) {
    ps.push({ kind: 'circle', layer: arm('EST', d.crossTies.dia), c: pt(x * K, y * K), r: 0.8 * s, dia: d.crossTies.dia });
  }
  for (const [x, z] of d.lapTies?.at ?? []) ps.push({ kind: 'circle', layer: arm('EST', d.lapTies!.dia), c: pt(x * K, z * K), r: 0.8 * s, dia: d.lapTies!.dia });
  for (const c of d.columns) {
    const xs = c.outline.map((q) => q.x * K);
    ps.push(rect(HORM, Math.min(...xs), 0, Math.max(...xs), H));
    const near = Math.min(...c.bars.map((b) => b.y));
    for (const b of c.bars.filter((q) => Math.abs(q.y - near) < 1e-6)) ps.push(seg(arm('BORDE', b.dia), pt(b.x * K, 0), pt(b.x * K, H), b.dia));
  }
  const under = row.onFooting ? -FOOT * K : 0;
  ps.push(dim(pt(0, under), pt(L, under), -6, cm(o.fmt, d.length)), dim(pt(0, 0), pt(0, H), clear + (row.onFooting ? FOOT_OUT / s + 8 : 0), cm(o.fmt, row.height)));
  return ps;
}

export function wallSectionPrimitives(row: WallRow, o: WallPlanOptions): Primitive[] {
  const d = wallDetail(row, o.code), s = o.scale, L = d.length * K, T = d.thickness * K, cov = d.cover * K, hd = d.horizontals.dia;
  const ps: Primitive[] = [rect(HORM, 0, 0, L, T)];
  const hor = arm('HOR', hd);
  const hooked = d.ends.kind === 'hook' ? wallHorizontalShapes(row, d, rulesFor(o.code).bends).horizontal : null;
  for (const y of d.horizontals.y) ps.push(hooked ? { kind: 'polyline', layer: hor, points: hooked.pts.map(([u]) => pt(cov + u * K, y * K)), dia: hd } : seg(hor, pt(cov, y * K), pt(L - cov, y * K), hd));
  if (d.ends.kind === 'ubar' && d.horizontals.y.length === 2) {
    const [ya, yb] = d.horizontals.y.map(y => y * K) as [number, number];
    for (const end of [0, 1]) {
      const xe = wallUBarX(d, end, 0) * K, tip = wallUBarX(d, end, d.ends.lap) * K;
      ps.push({ kind: 'polyline', layer: hor, points: [pt(tip, ya), pt(xe, ya), pt(xe, yb), pt(tip, yb)], dia: hd });
    }
  }
  const t = d.boundary?.ties;
  if (t && d.boundary) {
    const bl = d.boundary.length * K, est = arm('EST', t.dia), legs = t.legs ?? 2;
    ps.push(rect(est, cov, cov, bl, T - cov, t.dia), rect(est, L - bl, cov, L - cov, T - cov, t.dia));
    for (let k = 0; k < legs - 2; k++) {
      const x = cov + ((k + 1) * (bl - 2 * cov)) / (legs - 1);
      ps.push(seg(est, pt(x, cov), pt(x, T - cov), t.dia), seg(est, pt(L - x, cov), pt(L - x, T - cov), t.dia));
    }
  }
  if (d.crossTies && d.horizontals.y.length === 2) for (const x of wallLevels(d.length, d.crossTies.along)) {
    ps.push(seg(arm('EST', d.crossTies.dia), pt(x * K, d.horizontals.y[0]! * K), pt(x * K, d.horizontals.y[1]! * K), d.crossTies.dia));
  }
  for (const v of d.verticals) ps.push({ kind: 'circle', layer: arm(v.boundary ? 'BORDE' : 'VERT', v.dia), c: pt(v.x * K, v.y * K), r: v.dia / 2, fill: true, dia: v.dia });
  for (const c of d.columns) {
    ps.push({ kind: 'polyline', layer: HORM, points: [...c.outline, c.outline[0]!].map((q) => pt(q.x * K, q.y * K)) });
    for (const b of c.bars) ps.push({ kind: 'circle', layer: arm('BORDE', b.dia), c: pt(b.x * K, b.y * K), r: b.dia / 2, fill: true, dia: b.dia });
    const xs = c.outline.map((q) => q.x * K);
    ps.push(label(pt((Math.min(...xs) + Math.max(...xs)) / 2, Math.max(...c.outline.map((q) => q.y * K)) + 2 * s), columnTag(c), 2.2, 'center'));
  }
  ps.push(dim(pt(0, 0), pt(L, 0), -6, cm(o.fmt, d.length)), dim(pt(L, 0), pt(L, T), -6, cm(o.fmt, d.thickness)));
  const local = (p: Record<string, string | number>) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'number' && !Number.isInteger(v) ? o.fmt(v, 1) : typeof v === 'string' && /^\d+\.\d+$/.test(v) ? o.fmt(Number(v), v.split('.')[1]!.length) : v]));
  const notes = [wallLabel(row.adopted), ...d.notes.map((n) => `${n.params ? o.tr(n.key, local(n.params)) : o.tr(n.key)}${n.clause ? ` — ${n.clause}` : ''}`)];
  notes.forEach((n, i) => ps.push(label(pt(0, -(14 + i * 4) * s), n, 2.2)));
  return ps;
}

export function wallScheduleRows(row: WallRow, all: readonly WallRow[], code: SheetCode): ScheduleRow[] {
  const el = scheduleElements({ line: [], column: [], slab: [], wall: [...all] }, { code, slabCover: 0.02 }).filter((e) => e.key === row.key);
  return scheduleOf(el, { code, scope: 'element' }).rows;
}

const wallLayer = (r: ScheduleRow): ArmLayer => (r.kind === 'horizontal' || r.kind === 'ubar' ? 'HOR' : r.kind === 'boundary' ? 'BORDE' : r.kind === 'vertical' ? 'VERT' : 'EST');

export function wallPlans(row: WallRow, all: readonly WallRow[], o: WallPlanOptions): DrawingInput[] {
  return [
    framed(`${row.key}:elev`, `${o.tr('rcSheets.wallFig.title', { name: row.name })} · ${o.tr('rcSheets.wallFig.elevation')}`, wallElevationPrimitives(row, o, all), o.scale, o.group),
    framed(`${row.key}:sec`, `${row.name} · ${o.tr('rcSheets.wallFig.plan')}`, wallSectionPrimitives(row, o), o.scale, o.group),
    ...scheduleTables(row.key, o.tr('rcSheets.plans.schedule', { name: row.name }), wallScheduleRows(row, all, o.code), wallLayer, o, o.group),
  ];
}
