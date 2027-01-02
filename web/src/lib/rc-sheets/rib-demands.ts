import { planAxis } from '../axes/plan-names';
import { bending, chain, incidence, lengthOf, runStations, softOf, type DemandInput, type El } from './demands';
import { toppingParts, type RibStretch } from './rib-topping';
import type { Signed } from './types';

/** A ribbed slab of the model as its ribs carry it: the slab, its ribs' section and spacing, and the rib members of each way. */
export interface RibSystemInput {
  slab: number; name: string; level?: string; typology: 'joist' | 'waffle';
  /** Rib width, whole depth and topping, m; spacing centre to centre, m. */
  bw: number; h: number; hf: number; spacing: number;
  /** The rib members' axis below the topping's middle surface, m: the lever their axial force works the T with. */
  drop: number;
  /** Degrees from X each way of ribs runs. */
  angles: readonly number[];
  elements: readonly number[];
}

export type RibEnds = 'simple' | 'oneEnd' | 'both' | 'cantilever';

/** One rib, from slab edge to slab edge: its length, where it bears, and where it hogs, m along it. */
export interface RibLine { length: number; supports: number[]; hog: Array<[number, number]> }

/** The ribs of one way of a ribbed slab, as the most loaded of them asks: the T's moments, its shear, its longest span. */
export interface RibDemand {
  key: string; name: string; level?: string; slab: number; typology: 'joist' | 'waffle';
  way: number; angle: number;
  bw: number; h: number; hf: number; spacing: number; clear: number;
  /** The T's moment, the rib's own, its axial force times its lever to the topping and the topping's own: sagging and hogging, kN·m per rib. */
  mPos: Signed; mNeg: Signed;
  /** The T's shear: the rib's own and its topping's, kN per rib. */
  vu: Signed;
  span: { length: number; ends: RibEnds };
  /** A waffle's other way's longest span, m. */
  otherSpan?: number;
  lines: RibLine[];
  memberKeys: string[];
  missing?: string[];
}

const TOL = 1e-3;

/** Groups of members that touch, each in order along its run. */
function runs(m: DemandInput, ids: readonly number[]): Array<Array<{ e: El; forward: boolean }>> {
  const parent = new Map<number, number>();
  const find = (x: number): number => { let r = x; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(x, r); return r; };
  const byNode = new Map<number, number>();
  for (const id of ids) {
    parent.set(id, id);
    const e = m.elements.get(id);
    if (!e) continue;
    for (const n of [e.nodeI, e.nodeJ]) { const o = byNode.get(n); if (o === undefined) byNode.set(n, id); else parent.set(find(id), find(o)); }
  }
  const comps = new Map<number, number[]>();
  for (const id of ids) { const r = find(id); comps.set(r, [...(comps.get(r) ?? []), id]); }
  return [...comps.values()].flatMap((c) => { const r = chain(m, c); return r ? [r] : []; });
}

/** Where a rib hogs, as zones along it: each result set's runs of hogging stations, merged where they overlap or touch. */
export function hogZones(sets: ReadonlyArray<ReadonlyArray<{ x: number; m: number }>>): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  let step = 0;
  for (const list of sets) {
    let open: [number, number] | null = null;
    list.forEach(({ x, m }, i) => {
      if (i > 0) step = Math.max(step, x - list[i - 1]!.x);
      if (m < -1e-6) { if (open) open[1] = x; else open = [x, x]; } else if (open) { spans.push(open); open = null; }
    });
    if (open) spans.push(open);
  }
  const out: Array<[number, number]> = [];
  for (const [a, b] of spans.sort((p, q) => p[0] - q[0])) {
    const last = out[out.length - 1];
    if (last && a - last[1] <= step + 1e-6) last[1] = Math.max(last[1], b); else out.push([a, b]);
  }
  return out;
}

/**
 * Every way of every ribbed slab, read from the rib members of each combination. A rib bears where
 * it meets a beam, a column, a wall's shell or a support; an end that meets none is free. The T's
 * shear is the rib member's plus its topping's. Its moment is the member's, plus its axial force
 * times its lever to the topping, plus the topping's own. The last two are known at the middle of
 * each member and grow along it with the topping's shear, so the T balances its loads on any mesh.
 */
export function ribDemands(m: DemandInput, systems: readonly RibSystemInput[]): RibDemand[] {
  const inc = incidence(m);
  const ribIds = new Set(systems.flatMap((s) => s.elements));
  const wallNodes = new Set<number>();
  for (const sh of [...(m.shells.quads?.values() ?? []), ...(m.shells.plates?.values() ?? [])]) {
    const zs = sh.nodes.map((n) => m.nodes.get(n)?.z ?? 0);
    if (Math.max(...zs) - Math.min(...zs) > 0.5) for (const n of sh.nodes) wallNodes.add(n);
  }
  const out: RibDemand[] = [];
  for (const s of systems) {
    const bears = (n: number) => m.supportNodes.has(n) || wallNodes.has(n) || (inc.get(n) ?? []).some((o) => !ribIds.has(o.id) && o.slabRib === undefined);
    s.angles.forEach((deg, way) => {
      const u = { x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) };
      const mine = s.elements.filter((id) => {
        const e = m.elements.get(id), a = e && m.nodes.get(e.nodeI), b = e && m.nodes.get(e.nodeJ);
        if (!a || !b) return false;
        const L = Math.hypot(b.x - a.x, b.y - a.y);
        return L > 0 && Math.abs(((b.x - a.x) * u.x + (b.y - a.y) * u.y) / L) > 0.999;
      });
      if (!mine.length) return;
      const lines: RibLine[] = [];
      let mPos: Signed = { value: 0 }, mNeg: Signed = { value: 0 }, vu: Signed = { value: 0 };
      let span = { length: 0, ends: 'simple' as RibEnds };
      const missing = new Set<string>();
      const inTopping = toppingParts(m, s.slab, s.spacing, u, mine.map((id): RibStretch => {
        const e = m.elements.get(id)!, [a, b] = [m.nodes.get(e.nodeI)!, m.nodes.get(e.nodeJ)!], t = [a, b].map((p) => p.x * u.x + p.y * u.y);
        return { id, t0: Math.min(...t), t1: Math.max(...t), off: a.y * u.x - a.x * u.y };
      }));
      const shares = new Map(m.sets.map((set) => [set, inTopping(set)]));
      for (const run of runs(m, mine)) {
        const nodes = [run[0]!.forward ? run[0]!.e.nodeI : run[0]!.e.nodeJ, ...run.map(({ e, forward }) => (forward ? e.nodeJ : e.nodeI))];
        const at: number[] = [0];
        for (const { e } of run) at.push(at[at.length - 1]! + lengthOf(m, e));
        const length = at[at.length - 1]!;
        const supports = nodes.flatMap((n, i) => (bears(n) ? [at[i]!] : []));
        const read: Array<Array<{ x: number; m: number }>> = [];
        for (const set of m.sets) {
          const share = shares.get(set)!;
          const list = run.flatMap((member, i) => {
            const { e } = member, along = m.nodes.get(e.nodeI)!, to = m.nodes.get(e.nodeJ)!, sign = (to.x - along.x) * u.x + (to.y - along.y) * u.y > 0 ? 1 : -1;
            const part = share.get(e.id) ?? { shear: 0, moment: 0 }, soft = softOf(m, e, set), shear = sign * part.shear * soft.shear, middle = lengthOf(m, e) / 2;
            return runStations(m, [member], set, bending).map(({ x, s: f }) => ({
              x: at[i]! + x, v: f.vz + shear, m: f.my + f.n * s.drop + part.moment * soft.moment + (member.forward ? shear : -shear) * (x - middle),
            }));
          });
          if (!list.length) { missing.add(set.name); continue; }
          read.push(list.map(({ x, m: mt, v }) => {
            if (mt > mPos.value) mPos = { value: mt, source: { combo: set.name, x } };
            if (-mt > mNeg.value) mNeg = { value: -mt, source: { combo: set.name, x } };
            if (Math.abs(v) > vu.value) vu = { value: Math.abs(v), source: { combo: set.name, x } };
            return { x, m: mt };
          }));
        }
        const hog = hogZones(read);
        lines.push({ length, supports, hog });
        const cuts = [0, ...supports.filter((x) => x > TOL && x < length - TOL), length];
        for (let i = 0; i + 1 < cuts.length; i++) {
          const L = cuts[i + 1]! - cuts[i]!;
          const left = i === 0 ? supports.some((x) => x < TOL) : true, right = i + 2 === cuts.length ? supports.some((x) => x > length - TOL) : true;
          const inner = (i > 0 ? 1 : 0) + (i + 2 < cuts.length ? 1 : 0);
          const ends: RibEnds = !left || !right ? 'cantilever' : inner === 2 ? 'both' : inner === 1 ? 'oneEnd' : 'simple';
          if (L > span.length) span = { length: L, ends };
        }
      }
      out.push({
        key: `rib:${s.slab}:${way}`, name: s.angles.length > 1 ? `${s.name}-${planAxis(Math.abs(u.x) >= Math.abs(u.y) ? 'x' : 'y')}` : s.name, ...(s.level ? { level: s.level } : {}),
        slab: s.slab, typology: s.typology, way, angle: deg,
        bw: s.bw, h: s.h, hf: s.hf, spacing: s.spacing, clear: Math.max(0, s.spacing - s.bw),
        mPos, mNeg, vu, span, lines, memberKeys: mine.map((id) => `e${id}`),
        ...(missing.size ? { missing: [...missing] } : {}),
      });
    });
    const mine = out.filter((d) => d.slab === s.slab);
    if (mine.length === 2) { mine[0]!.otherSpan = mine[1]!.span.length; mine[1]!.otherSpan = mine[0]!.span.length; }
    if (mine.length === 2 && mine[0]!.name > mine[1]!.name) { const i = out.indexOf(mine[0]!); out.splice(i, 2, mine[1]!, mine[0]!); }
  }
  return out;
}
