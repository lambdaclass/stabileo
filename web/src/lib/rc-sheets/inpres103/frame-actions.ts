import { OVERSTRENGTH_103, PHI_103, elasticR, type Settings103 } from '../../codes/inpres103/basis';
import { LEAST_SHEAR, OMEGA_ENDS, REDUCTION_MOST, axialReduction, capacityMoment, elasticMoment, hingeRaise, momentFactor, momentReduction, omegaOf, shearFactor, type Frame103 } from '../../codes/inpres103/column';
import { DUAL_FROM, dualAxialReduction, dualMomentReduction, dualOmega, dualShearFactor } from '../../codes/inpres103/dual';
import type { BeamDemand } from '../beam-row';
import type { ColumnDemand } from '../column-row';
import { hingeEnds } from './beam';
import type { AxisActions103, CapacityPoint, ColumnActions103, EndActions103, EndMoments, Sense, WallShare103 } from './types';

type Plan = [number, number];
type Axis = 'x' | 'y';
const AXES: readonly Axis[] = ['x', 'y'];

/** A span as the columns at its ends see it. */
export interface Span103 { demand: BeamDemand; mo: EndMoments; /** From its start to its end in plan, of length one. */ way: Plan }
export interface FrameModel103 {
  settings: Settings103;
  spans: readonly Span103[];
  columns: readonly ColumnDemand[];
  fc: (d: ColumnDemand) => number;
  fy: number;
  /** Moc of the foot of each stack's first storey as designed, kN·m; absent, its least. */
  feet?: ReadonlyMap<string, { x: number; y: number }>;
  /** The hoops each storey needs at its foot, cm² a metre, by its key. */
  hoops?: ReadonlyMap<string, { x: number; y: number }>;
  /** What the walls take of each case, where the building has them. */
  walls?: readonly WallShare103[];
}

/** A beam whose way makes a larger angle with an axis than 60° holds nothing about it. */
const ALONG = 0.5;
/** Under this share of the largest of its level, the beams' moment under a case says nothing of φob. */
const SPEAKS = 0.02;
const LEAST_STEEL = 0.008;

const dot = (a: Plan, b: Plan) => a[0] * b[0] + a[1] * b[1];
const unit = (a: readonly [number, number]): Plan => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };

const SENSES: readonly Sense[] = [0, 1];
/** An axis taken one way whichever way its column was drawn, so that a push means the same to every column. */
const facing = (a: Plan): Plan => (a[0] < -0.01 || (a[0] <= 0.01 && a[1] < 0) ? [-a[0], -a[1]] : a);

interface Pull { cos: number; near: { neg: number; pos: number }; v: { sag: number; hog: number }; me: number[]; depth: number; web: number }

/** One end of a span at its column: its moments brought to the column's axis, and the shear of its two hinges, by whether that end sags or hogs. */
function pullOf(s: Span103, at: 'start' | 'end', axis: Plan): Pull {
  const far = at === 'start' ? 'end' : 'start', half = s.demand.supportHalf ?? s.demand.faces ?? { start: 0, end: 0 };
  const ln = Math.max(0.1, s.demand.length - half.start - half.end), can = hingeEnds(s.demand);
  const mo = (k: 'start' | 'end') => (can[k] ? s.mo[k] : { neg: 0, pos: 0 });
  const v = { sag: (mo(at).pos + mo(far).neg) / ln, hog: (mo(at).neg + mo(far).pos) / ln };
  const out: Plan = at === 'start' ? s.way : [-s.way[0], -s.way[1]];
  return { cos: dot(out, axis), near: can[at] ? { neg: mo(at).neg + v.hog * half[at], pos: mo(at).pos + v.sag * half[at] } : { neg: 0, pos: 0 }, v, me: s.demand.inpres?.quake[at] ?? [], depth: s.demand.h, web: s.demand.b };
}

interface Joint { pulls: Pull[]; mo: [number, number]; me: number[]; depth?: number; web?: number }

/** What the beams give a joint about an axis: Mo in both senses, and what each case gave them; a case with no signs, as a spectrum's, adds them up. */
function jointOf(spans: readonly Span103[], node: number, axis: Plan, unsigned: readonly boolean[]): Joint {
  const pulls = spans.flatMap((s) => (['start', 'end'] as const).flatMap((k) => {
    const line = s.demand.line;
    if (!line || (k === 'start' ? line.startNode : line.endNode) !== node) return [];
    const p = pullOf(s, k, axis);
    return Math.abs(p.cos) >= ALONG ? [p] : [];
  }));
  const sum = (sense: 1 | -1) => pulls.reduce((t, p) => t + Math.abs(p.cos) * (Math.sign(p.cos) === sense ? p.near.pos : p.near.neg), 0);
  const me = unsigned.map((plain, c) => Math.abs(pulls.reduce((t, p) => t + (plain ? Math.abs(p.cos) : p.cos) * (p.me[c] ?? 0), 0)));
  return { pulls, mo: [sum(1), sum(-1)], me, ...(pulls.length ? { depth: Math.min(...pulls.map((p) => p.depth)), web: Math.min(...pulls.map((p) => p.web)) } : {}) };
}

interface Stack { storeys: ColumnDemand[]; levels: number[]; axes: Record<Axis, Plan>; joints: Record<Axis, Joint[]> }

/** The columns one over another, whatever physical column each storey belongs to, from the foot up. */
function stacksOf(columns: readonly ColumnDemand[]): ColumnDemand[][] {
  const over = new Map(columns.flatMap((d) => (d.nodes ? [[d.nodes.bottom, d] as const] : []))), heads = new Set(columns.flatMap((d) => (d.nodes ? [d.nodes.top] : [])));
  return columns.filter((d) => d.nodes && !heads.has(d.nodes.bottom)).map((d) => {
    const list = [d];
    for (let next = over.get(d.nodes!.top); next && !list.includes(next); next = over.get(next.nodes!.top)) list.push(next);
    return list;
  });
}

/** The way every case pushes the frame, from the shear at its feet. */
function waysOf(stacks: readonly ColumnDemand[][], cases: number): Array<Plan | null> {
  return Array.from({ length: cases }, (_, c) => {
    const v = stacks.reduce<Plan>((t, s) => { const p = s[0]!.inpres?.push[c]; return p ? [t[0] + p[0], t[1] + p[1]] : t; }, [0, 0]);
    return Math.hypot(...v) > 0 ? unit(v) : null;
  });
}

/** A foot or a head with next to no moment is where the storey inflects. */
const inflects = (top: number, bottom: number) => top * bottom <= 1e-3 * Math.max(top * top, bottom * bottom);

/** What capacity design asks of every storey of every column of the frame, by its key. */
export function columnActions103(f: FrameModel103): { actions: Map<string, ColumnActions103>; /** The stacks whose moments follow their foot. */ byFoot: Set<string> } {
  const s = f.settings, stacks = stacksOf(f.columns), cases = Math.max(0, ...f.columns.map((d) => d.inpres?.push.length ?? 0)), ways = waysOf(stacks, cases);
  const unsigned = Array.from({ length: cases }, (_, c) => f.spans.every((x) => (['start', 'end'] as const).every((k) => (x.demand.inpres?.quake[k][c] ?? 0) >= -1e-9)));
  const read: Stack[] = stacks.filter((l) => l.every((d) => d.inpres && d.plan)).map((storeys) => {
    const axes = { x: facing(unit(storeys[0]!.plan!.ez)), y: facing(unit(storeys[0]!.plan!.ey)) };
    const levels = storeys.reduce<number[]>((l, d) => [...l, (l[l.length - 1] ?? 0) + d.length], []);
    return { storeys, levels, axes, joints: { x: storeys.map((d) => jointOf(f.spans, d.nodes!.top, axes.x, unsigned)), y: storeys.map((d) => jointOf(f.spans, d.nodes!.top, axes.y, unsigned)) } };
  });
  const acts = (axis: Plan, c: number) => { const w = ways[c]; return !!w && Math.abs(dot(w, axis)) >= ALONG; };
  const loudest = Array.from({ length: cases }, (_, c) => Math.max(0, ...read.flatMap((k) => AXES.flatMap((a) => k.joints[a].map((j) => j.me[c]!)))));

  const actions = new Map<string, ColumnActions103>(), byFoot = new Set<string>();
  const pending: Array<{ plane: string; points: EndActions103 }> = [];
  for (const k of read) {
    const count = k.storeys.length, foot = k.storeys[0]!, joins = (a: Axis) => k.joints[a].some((j) => j.pulls.length > 0);
    const strongest = (a: Axis) => Math.max(0, ...k.storeys.flatMap((d) => [...d.inpres![a].top, ...d.inpres![a].bottom].map(Math.abs)));
    const frame: Frame103 = AXES.every((a) => joins(a) || strongest(a) > 0.1 * strongest(a === 'x' ? 'y' : 'x')) ? 'space' : 'plane';
    /** φob of each joint under each case that acts along the axis, by the way it pushes. */
    const phiOb = (a: Axis, storey: number, c: number, way: Sense): number | null => {
      const j = k.joints[a][storey];
      return j && j.pulls.length && j.me[c]! > SPEAKS * loudest[c]! ? j.mo[way] / j.me[c]! : null;
    };
    const phiOc = (a: Axis, c: number): number => {
      const me = Math.abs(foot.inpres![a].bottom[c]!), moc = f.feet?.get(foot.key)?.[a];
      return Math.max(moc !== undefined && me > 0 ? moc / me : 0, (OVERSTRENGTH_103 / PHI_103.flexure) * hingeRaise(s, frame));
    };
    k.storeys.forEach((d, i) => {
      const hinge = { top: s.mechanism === 'storey', bottom: i === 0 || s.mechanism === 'storey' };
      const axisOf = (a: Axis): AxisActions103 | null => {
        const q = d.inpres![a], live = ways.flatMap((_, c) => (acts(k.axes[a], c) ? [c] : []));
        if (!live.length) return null;
        const first = (c: number) => { if (unsigned[c]) return 0; const n = k.storeys.findIndex((x) => inflects(x.inpres![a].top[c]!, x.inpres![a].bottom[c]!)); return n < 0 ? count : n; };
        /** The factor that brings a case's moments at a level to the hinges' overstrength, and whether it is the foot's. */
        const factorAt = (level: number, c: number, way: Sense): { phi: number; foot: boolean } => {
          const own = level > 0 && level > first(c) ? phiOb(a, level - 1, c, way) : null;
          return own === null ? { phi: phiOc(a, c), foot: true } : { phi: own, foot: false };
        };
        const level = { bottom: i, top: i + 1 }, at = (l: number) => live.map((c) => SENSES.map((w) => factorAt(l, c, w))), spoken = { bottom: at(i), top: at(i + 1) };
        const byItsFoot = [...(hinge.bottom ? [] : spoken.bottom), ...(hinge.top ? [] : spoken.top)].flat().some((x) => x.foot);
        if (byItsFoot) byFoot.add(foot.key);
        const beside = s.ductility === 'full' && f.walls && live.every((c) => (f.walls![c]?.share ?? 0) >= DUAL_FROM) ? Math.min(...live.map((c) => f.walls![c]!.height)) : undefined;
        const shareV = shearFactor(s.ductility, frame), ownV = beside === undefined ? shareV : dualShearFactor(i + 1, count), gravityV = s.ductility === 'limited' || (beside !== undefined && s.edition === '2021') ? q.gravity.v : 0;
        const vOf = (n: number, w: Sense) => { const phi = Math.max(hinge.bottom ? 0 : spoken.bottom[n]![w]!.phi, hinge.top ? 0 : spoken.top[n]![w]!.phi); return ownV * phi * q.v[live[n]!]! + gravityV; };
        const far = Math.max(0, ...live.map((c) => { const p = q.top[c]!, r = q.bottom[c]!; return unsigned[c] || inflects(p, r) ? 0 : Math.min(Math.abs(p), Math.abs(r)) / Math.max(Math.abs(p), Math.abs(r)); }));
        const endOf = (end: 'top' | 'bottom'): EndActions103 => {
          const lvl = level[end], until = Math.max(...live.map((c) => (first(c) > 0 && first(c) < count ? k.levels[first(c)]! : 0)));
          const omega = beside === undefined ? omegaOf(s, frame, k.levels, i + 1, end === 'top' ? 'head' : 'foot', until || undefined) : dualOmega(frame, k.levels, lvl, beside, s.t1), factor = momentFactor(s.ductility, frame, omega);
          const hb = Math.min(k.joints[a][lvl - 1]?.depth ?? 0, end === 'top' ? d.joints?.top ?? Infinity : d.joints?.bottom ?? Infinity);
          const each = live.flatMap((c, n) => SENSES.map((w) => {
            const own = spoken[end][n]![w]!.phi, me = Math.abs(q[end][c]!), most = s.ductility === 'limited' ? elasticMoment(me, q.gravity[end], s.r) : Infinity;
            const phi = me > 0 ? Math.min(own, most / me) : own, v = shareV * phi * q.v[c]!;
            return { w, phi, mu: capacityMoment({ phiOb: phi, factor, me, hb, vu: v }) };
          }));
          const worst = each.reduce((w, x) => (x.mu > w.mu ? x : w)), by = SENSES.map((w) => (hinge[end] ? 0 : Math.max(...each.filter((x) => x.w === w).map((x) => x.mu)))) as [number, number];
          return { points: hinge[end] ? null : [], whole: Math.max(...by), by, omega, phi: worst.phi };
        };
        const er = elasticR(s);
        return {
          frame, cantilever: byItsFoot, far, top: endOf('top'), bottom: endOf('bottom'), shears: SENSES.map((w) => ({ v: Math.max(...live.map((_, n) => vOf(n, w))), pu: 0 })), vLeast: LEAST_SHEAR * Math.max(...live.map((c) => q.v[c]!)),
          ...(er === undefined ? {} : { vElastic: (er * Math.max(...live.map((c) => q.v[c]!)) + q.gravity.v) / PHI_103.shear }), raise: hingeRaise(s, frame),
          ...(beside === undefined ? {} : { dual: { v: Math.max(...live.flatMap((_, n) => SENSES.map((w) => vOf(n, w)))), head: Math.max(...live.flatMap((c, n) => SENSES.map((w) => spoken.top[n]![w]!.phi * Math.abs(q.top[c]!)))), gravity: gravityV, hb: Math.min(k.joints[a][i]?.depth ?? 0, d.joints?.top ?? Infinity) } }),
        };
      };
      const x = axisOf('x'), y = axisOf('y');
      /** What the beams' hinges over a storey press on it each way the earthquake pushes, kN. */
      const swing = (a: Axis): [number, number] => {
        let ahead = 0;
        let back = 0;
        for (const j of k.joints[a].slice(i)) for (const p of j.pulls) { ahead += p.cos > 0 ? -p.v.sag : p.v.hog; back += p.cos > 0 ? p.v.hog : -p.v.sag; }
        return [ahead, back];
      };
      const press = { x: swing('x'), y: swing('y') }, omega = Math.max(...[x, y].flatMap((o) => (o ? [o.top.omega, o.bottom.omega] : [])), OMEGA_ENDS[frame].least);
      const rv = Math.max(...[x, y].map((o) => (!o ? 0 : o.dual ? dualAxialReduction(count - i - 1) : axialReduction(s.ductility, omega, count - i - 1))), x || y ? 0 : axialReduction(s.ductility, omega, count - i - 1));
      const most = (a: Axis) => Math.max(0, ...press[a]), least = (a: Axis) => Math.min(0, ...press[a]), g = d.inpres!.gravity;
      const poe = { compression: rv * (most('x') + most('y')), tension: -rv * (least('x') + least('y')), rv };
      const pu = { min: g.min - poe.tension, max: g.max + poe.compression };
      /** The axial forces that come with a push along an axis, whatever the other brings. */
      const withPush = (a: Axis, w: Sense): [number, number] => { const o = a === 'x' ? 'y' : 'x'; return [g.min + rv * (press[a][w] + least(o)), g.max + rv * (press[a][w] + most(o))]; };
      for (const [a, o] of [['x', x], ['y', y]] as const) o?.shears.forEach((v, w) => { v.pu = withPush(a, w as Sense)[0]; });
      const limit = f.fc(d) * d.b * d.h * 1000 * (d.round ? Math.PI / 4 : 1);
      for (const [a, o] of [['x', x], ['y', y]] as const) for (const end of ['top', 'bottom'] as const) {
        const e = o?.[end];
        if (!e?.points) continue;
        for (const w of SENSES) for (const p of withPush(a, w)) {
          const rm = s.ductility === 'limited' ? 1 : o?.dual ? dualMomentReduction(e.omega, p / limit) : momentReduction(e.omega, p / limit, { rhoT: LEAST_STEEL, fc: f.fc(d), fy: f.fy });
          e.points.push({ pu: p, mu: e.by[w], rm, sense: w });
        }
        const n: Plan = [-k.axes[a][1], k.axes[a][0]], off = d.plan!.x * n[0] + d.plan!.y * n[1], turn = Math.round((Math.atan2(n[1], n[0]) * 180) / Math.PI + 360) % 180;
        pending.push({ plane: `${turn}|${Math.round(off * 5)}|${Math.round((d.plan!.z + (end === 'top' ? d.length : 0)) * 10)}|${end}`, points: e });
      }
      actions.set(d.key, {
        x, y, pu, poe, hinge, whole: { top: i === 0, bottom: s.edition === '2021' && count > 1 && i === count - 1 }, storey: i + 1,
        storeys: { count, height: k.levels[count - 1]!, least: Math.min(...k.storeys.map((o) => o.length)) },
        beams: (({ top, bottom }) => ({ ...(top === undefined ? {} : { top }), ...(bottom === undefined ? {} : { bottom }) }))({ top: shallowest(k, i), bottom: i > 0 ? shallowest(k, i - 1) : undefined }),
        webs: { ...narrowest(k, i, 'x'), ...narrowest(k, i, 'y') },
        ...((over) => (over ? { over } : {}))(f.hoops?.get(k.storeys[i + 1]?.key ?? '')),
      });
    });
  }
  shareReductions(pending);
  return { actions, byFoot };
}

const shallowest = (k: Stack, storey: number): number | undefined => { const l = AXES.flatMap((a) => (k.joints[a][storey]?.depth === undefined ? [] : [k.joints[a][storey]!.depth!])); return l.length ? Math.min(...l) : undefined; };

const narrowest = (k: Stack, storey: number, a: Axis): { [_ in Axis]?: number } => { const l = [storey, storey - 1].flatMap((i) => { const w = k.joints[a][i]?.web; return w === undefined ? [] : [w]; }); return l.length ? { [a]: Math.min(...l) } : {}; };

/** Of the moments of the columns in a plane at a storey under one push, no more than a tenth is taken off: past it every reduction is shared down. */
function shareReductions(list: ReadonlyArray<{ plane: string; points: EndActions103 }>): void {
  const planes = new Map<string, EndActions103[]>();
  for (const x of list) { const l = planes.get(x.plane); if (l) l.push(x.points); else planes.set(x.plane, [x.points]); }
  for (const ends of planes.values()) {
    const kept = SENSES.map((w) => {
      const all = ends.reduce((t, e) => t + e.by[w], 0), off = ends.reduce((t, e) => t + e.by[w] * (1 - Math.min(1, ...e.points!.filter((p) => p.sense === w).map((p) => p.rm))), 0);
      return off > REDUCTION_MOST * all ? (REDUCTION_MOST * all) / off : 1;
    });
    for (const e of ends) e.points = e.points!.map((p): CapacityPoint => { const rm = 1 - kept[p.sense]! * (1 - p.rm); return { ...p, mu: rm * e.by[p.sense], rm }; });
  }
}
