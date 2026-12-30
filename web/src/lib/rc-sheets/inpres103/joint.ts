import { OVERSTRENGTH_103, clauses103, type Settings103 } from '../../codes/inpres103/basis';
import { JOINT_VERTICAL, columnShearAt, hingedJointShear, jointShear103, jointStressMost, jointWidth } from '../../codes/inpres103/joint';
import { barArea, groupsArea } from '../bars';
import type { BeamRow } from '../beam-row';
import type { ColumnDemand, ColumnRow } from '../column-row';
import type { Fmt } from '../format';
import { check, ratioOf, type BarGroup, type CheckLine, type ColumnAdopted } from '../types';
import { hingeEnds, slabPull } from './beam';
import type { ColumnActions103, EndMoments, SlabSteel } from './types';

type Plan = [number, number];
type Axis = 'x' | 'y';
const AXES: readonly Axis[] = ['x', 'y'];
const ALONG = 0.5;

/** A span with the bars it was given, as the joints at its ends see it. */
export interface Framing103 { row: BeamRow; mo: EndMoments; way: Plan; slab: readonly SlabSteel[] }

export interface JointContext103 {
  settings: Settings103;
  framing: readonly Framing103[];
  actions: ReadonlyMap<string, ColumnActions103>;
  fc: (d: ColumnDemand) => number;
  fy: number;
  /** Moc of a storey as designed, kN·m. */
  moc: (r: ColumnRow) => { x: number; y: number };
}

const dot = (a: Plan, b: Plan) => a[0] * b[0] + a[1] * b[1];
const unit = (a: readonly [number, number]): Plan => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };

/** The side of the square with a round column's area, m (2.4.1 (b)). */
export const equalSide = (d: Pick<ColumnDemand, 'b' | 'h' | 'round'>): { b: number; h: number } => { const s = (d.b * Math.sqrt(Math.PI)) / 2; return d.round ? { b: s, h: s } : { b: d.b, h: d.h }; };

export const barsAt = (row: BeamRow, k: 'start' | 'end'): { top: BarGroup[]; bottom: BarGroup[] } => row.adopted.at?.[k] ?? { top: row.adopted.top, bottom: row.adopted.bottom };

/** What the steel inside a face keeps between the corners, over what the face across it holds; a ring's stand all round. */
export function verticalSteel(a: ColumnAdopted, axis: Axis): { has: number; need: number } {
  if (a.ring) return { has: 1, need: 0 };
  const face = axis === 'x' ? { n: a.nx, dia: a.dx } : { n: a.ny, dia: a.dy }, side = axis === 'x' ? { n: a.ny, dia: a.dy } : { n: a.nx, dia: a.dx };
  return { has: 2 * side.n * barArea(side.dia), need: JOINT_VERTICAL * (2 * barArea(a.corner) + face.n * barArea(face.dia)) };
}

interface Shear { vj: number; stress: number; most: number; bj: number }

/** Vjh about an axis at the head of a storey, by the beams' hinges or, where the frame hinges them, by the columns'. */
function shearAt(r: ColumnRow, above: ColumnRow | undefined, axis: Axis, c: JointContext103): Shear | null {
  const d = r.demand, at = d.nodes?.top, e = d.plan && unit(axis === 'x' ? d.plan.ez : d.plan.ey), cap = c.actions.get(r.key);
  if (at === undefined || !e || !cap) return null;
  const pulls = c.framing.flatMap((f) => (['start', 'end'] as const).flatMap((k) => {
    const line = f.row.demand.line, cos = dot(k === 'start' ? f.way : [-f.way[0], -f.way[1]], e);
    if (!line || (k === 'start' ? line.startNode : line.endNode) !== at || Math.abs(cos) < ALONG) return [];
    return [{ f, k, cos, hinges: hingeEnds(f.row.demand)[k] }];
  }));
  if (!pulls.length) return null;
  const side = equalSide(d), [bc, hc] = axis === 'x' ? [side.b, side.h] : [side.h, side.b];
  const bj = Math.min(...pulls.map((p) => jointWidth(bc, hc, p.f.row.b))), frame = cap[axis]?.frame ?? 'space', most = jointStressMost(c.settings.edition, c.fc(d), frame);
  const stress = (vj: number): Shear => ({ vj, stress: vj / (bj * hc * 1000), most, bj });
  if (c.settings.mechanism === 'storey') {
    const own = c.moc(r)[axis], next = above ? c.moc(above)[axis] : 0, hb = Math.min(...pulls.map((p) => p.f.row.h));
    const vu = Math.min((2 * own) / Math.max(0.1, d.lu), above ? (2 * next) / Math.max(0.1, above.demand.lu) : Infinity);
    return stress(hingedJointShear(own, next, hb, vu));
  }
  const half = (p: (typeof pulls)[number]) => { const o = p.f.row.demand.supportHalf ?? p.f.row.demand.faces; return o ? (p.k === 'start' ? o.start : o.end) : hc / 2; };
  const by = (sense: 1 | -1) => {
    let steel = 0;
    let moment = 0;
    for (const p of pulls) {
      if (!p.hinges) continue;
      const sag = Math.sign(p.cos) === sense, bars = barsAt(p.f.row, p.k), far = p.k === 'start' ? 'end' : 'start', line = p.f.row.demand;
      const own = line.supportHalf ?? line.faces, ln = Math.max(0.1, line.length - (own ? own.start + own.end : 0)), mo = p.f.mo;
      const near = sag ? mo[p.k].pos : mo[p.k].neg, other = hingeEnds(line)[far] ? (sag ? mo[far].neg : mo[far].pos) : 0;
      steel += Math.abs(p.cos) * (sag ? groupsArea(bars.bottom) : groupsArea(bars.top) + slabPull(line, c.settings.edition, p.f.slab).area);
      moment += Math.abs(p.cos) * (near + ((near + other) / ln) * half(p));
    }
    return jointShear103(c.fy, steel, columnShearAt(moment, above?.demand.length ?? 0, d.length));
  };
  return stress(Math.max(by(1), by(-1)));
}

/** The storey that stands on each joint. */
export function storeysOver(rows: readonly ColumnRow[]): Map<number, ColumnRow> {
  return new Map(rows.flatMap((r) => (r.demand.nodes ? [[r.demand.nodes.bottom, r] as const] : [])));
}

/** The shear of each joint, left with the storey under it (2.4.2, 2.4.3). */
export function jointChecks103(rows: readonly ColumnRow[], c: JointContext103, fmt: Fmt): ColumnRow[] {
  const over = storeysOver(rows), cl = clauses103(c.settings).joint, name = `${fmt(OVERSTRENGTH_103)}·fy·As`;
  return rows.map((r) => {
    if (!c.actions.has(r.key) || r.demand.nodes === undefined) return r;
    const above = over.get(r.demand.nodes.top), shears = AXES.flatMap((a) => { const s = shearAt(r, above, a, c); return s ? [{ a, ...s }] : []; });
    const extra: CheckLine[] = [];
    if (shears.length) {
      const w = shears.reduce((p, q) => (q.stress / q.most > p.stress / p.most ? q : p));
      extra.push(check('rcSheets.v.seisJoint', w.stress <= w.most * (1 + 1e-6), { clause: `${cl.shear}, ${cl.most}`, demand: `${w.a}: Vjh = ${c.settings.mechanism === 'storey' ? '' : `${name} − Vcol = `}${fmt(w.vj)} kN (bj = ${fmt(w.bj * 100, 0)} cm)`, capacity: `vjh = ${fmt(w.stress)} ≤ ${fmt(w.most)} MPa`, ratio: ratioOf(w.stress, w.most) }));
    }
    if (!extra.length) return r;
    const fail = extra.some((x) => !x.ok);
    return { ...r, verifications: [...r.verifications, ...extra], status: fail ? 'fail' : r.status, checks: { ...r.checks, ok: r.checks.ok && !fail } };
  });
}
