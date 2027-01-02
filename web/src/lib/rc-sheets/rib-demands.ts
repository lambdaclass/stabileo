import { planAxis } from '../axes/plan-names';
import { bending, chain, incidence, lengthOf, runStations, type DemandInput, type El } from './demands';
import { barsAcross, laidAcrossStrips, momentsByZone, throughStrips, type BarStretch, type LaidRib, type RibStation } from './rib-strips';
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
  /** Its solid strips over the beams and walls, as their outlines in plan, m. */
  strips?: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
  /** With strips, its solid heads over the columns, which its ribs run into as well. */
  heads?: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
}

export type RibEnds = 'simple' | 'oneEnd' | 'both' | 'cantilever';

/** One rib, from slab edge to slab edge: its length, where it bears, where it hogs, and where it is lost in a solid strip, m along it. */
export interface RibLine { length: number; supports: number[]; hog: Array<[number, number]>; solid?: Array<[number, number]> }

/** The ribs of one way of a ribbed slab, as the most loaded of them asks: the T's moments, its shear, its longest span. */
export interface RibDemand {
  key: string; name: string; level?: string; slab: number; typology: 'joist' | 'waffle';
  way: number; angle: number;
  bw: number; h: number; hf: number; spacing: number; clear: number;
  /** The T's moment, the rib's own plus its axial force times its lever to the topping: sagging and hogging, kN·m per rib. */
  mPos: Signed; mNeg: Signed;
  /** The hogging over its supports in a slab solid there, on one spacing of the whole depth, kN·m. */
  mSolid?: Signed;
  vu: Signed;
  span: { length: number; ends: RibEnds };
  /** A waffle's other way's longest span, m. */
  otherSpan?: number;
  lines: RibLine[];
  /** How much the shells of a slab with strips bend in each of its parts, kN·m/m; on its first way. */
  zones?: ReturnType<typeof momentsByZone>;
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
 * moment is the rib member's plus its axial force times its lever to the topping, so the topping's
 * share of the T comes in with it.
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
    const across: BarStretch[][] = s.angles.map(() => []);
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
      let mPos: Signed = { value: 0 }, mNeg: Signed = { value: 0 }, vu: Signed = { value: 0 }, mSolid: Signed = { value: 0 };
      let span = { length: 0, ends: 'simple' as RibEnds };
      const missing = new Set<string>();
      const whole = runs(m, mine).map((run) => {
        const nodes = [run[0]!.forward ? run[0]!.e.nodeI : run[0]!.e.nodeJ, ...run.map(({ e, forward }) => (forward ? e.nodeJ : e.nodeI))];
        const at: number[] = [0];
        for (const { e } of run) at.push(at[at.length - 1]! + lengthOf(m, e));
        return { run, nodes, at, length: at[at.length - 1]! };
      });
      const laid: LaidRib[] = s.strips?.length ? laidAcrossStrips(m, s, u, whole, bears)
        : whole.map((r) => ({ off: 0, start: 0, runs: [{ ...r, from: 0, forward: true }], length: r.length, supports: r.nodes.flatMap((n, i) => (bears(n) ? [r.at[i]!] : [])), over: [] }));
      for (const rib of laid) {
        const { length, supports } = rib;
        const read: RibStation[][] = [];
        for (const set of m.sets) {
          const parts = rib.runs.map((r) => {
            const list = runStations(m, r.run, set, bending).map(({ x, s: f }): RibStation => ({ x: r.from + (r.forward ? x : r.length - x), m: f.my + f.n * s.drop, v: f.vz }));
            return r.forward ? list : list.reverse();
          });
          if (!parts.some((p) => p.length)) { missing.add(set.name); continue; }
          for (const { x, m: mt, v } of parts.flat()) {
            if (mt > mPos.value) mPos = { value: mt, source: { combo: set.name, x } };
            if (-mt > mNeg.value) mNeg = { value: -mt, source: { combo: set.name, x } };
            if (Math.abs(v) > vu.value) vu = { value: Math.abs(v), source: { combo: set.name, x } };
          }
          const through = rib.over.length ? throughStrips(s, rib, parts) : { list: parts.flat(), over: 0 };
          if (through.over > mSolid.value) mSolid = { value: through.over, source: { combo: set.name } };
          read.push(through.list);
        }
        const hog = hogZones(read);
        across[way]!.push(...barsAcross(rib, hog));
        lines.push({ length, supports, hog, ...(rib.over.length ? { solid: rib.over } : {}) });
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
        mPos, mNeg, ...(s.strips?.length ? { mSolid } : {}), vu, span, lines, memberKeys: mine.map((id) => `e${id}`),
        ...(missing.size ? { missing: [...missing] } : {}),
      });
    });
    const mine = out.filter((d) => d.slab === s.slab), g = s.strips?.length ? m.groups.find((x) => x.id === s.slab) : undefined;
    if (g) {
      const zones = momentsByZone(m, g, s, across);
      for (const d of mine) { const shells = zones.across[d.way]! * d.spacing; if (shells > (d.mSolid?.value ?? 0)) d.mSolid = { value: shells }; }
      for (const d of mine) if (d.way === 0) d.zones = zones;
    }
    if (mine.length === 2) { mine[0]!.otherSpan = mine[1]!.span.length; mine[1]!.otherSpan = mine[0]!.span.length; }
    if (mine.length === 2 && mine[0]!.name > mine[1]!.name) { const i = out.indexOf(mine[0]!); out.splice(i, 2, mine[1]!, mine[0]!); }
  }
  return out;
}
