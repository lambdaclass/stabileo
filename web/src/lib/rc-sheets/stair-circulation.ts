import type { StairDesignSpec } from '../engine/design/slabs/stairs';
import type { StairEntry } from '../model/stairs-pt';
import type { StairDemand } from './stair-row';
import type { StairShell } from './stair-demands';
import { landingDepth } from '../model/building/circulation';

type P2 = { x: number; y: number };

/** A stair or ramp of the Building mode as the sheets read it: its layout, and its plates unless it went in as loads. */
export interface CirculationInput {
  id: number; name: string; kind: 'stair' | 'ramp';
  width: number;
  flights: ReadonlyArray<{ kind: 'stairs' | 'ramp'; a: P2; b: P2; zA: number; zB: number; length: number; risers?: number; riser?: number; tread?: number }>;
  /** Landing `i` joins flight `i` to flight `i + 1`. */
  landings: ReadonlyArray<{ z: number; run: number; parts: ReadonlyArray<readonly P2[]> }>;
  quads: readonly number[];
  /** Put on its supports as loads, solved apart as one simple span: its waist and live load. */
  asLoads?: { waist: number; live: number };
  /** Its plates' live load, kN/m² of plan. */
  live?: number;
}

export interface CirculationModel {
  nodes: ReadonlyMap<number, { x: number; y: number; z?: number }>;
  quads: ReadonlyMap<number, StairShell>;
  entries: readonly StairEntry[];
  levelAt?: (z: number) => string;
  /** The live load a stair takes where the project states none, kN/m². */
  live: number;
}

const TOL = 0.02;

function inside(p: P2, poly: readonly P2[]): boolean {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) on = !on;
  }
  return on;
}

/** Which flight and which landing each of a circulation's plates belongs to, by where its centroid stands. */
function assign(c: CirculationInput, m: CirculationModel): { flights: number[][]; landings: number[][] } {
  const flights: number[][] = c.flights.map(() => []), landings: number[][] = c.landings.map(() => []);
  for (const id of c.quads) {
    const q = m.quads.get(id);
    const ps = q?.nodes.map((n) => m.nodes.get(n)).filter((p): p is NonNullable<typeof p> => !!p) ?? [];
    if (!ps.length) continue;
    const k = { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length, z: ps.reduce((s, p) => s + (p.z ?? 0), 0) / ps.length };
    const level = Math.max(...ps.map((p) => p.z ?? 0)) - Math.min(...ps.map((p) => p.z ?? 0)) < TOL;
    const l = level ? c.landings.findIndex((x) => Math.abs(x.z - k.z) < TOL && x.parts.some((part) => inside(k, part))) : -1;
    if (l >= 0) { landings[l]!.push(id); continue; }
    let best = -1, gap = Infinity;
    c.flights.forEach((f, i) => {
      const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) || 1, u = { x: (f.b.x - f.a.x) / L, y: (f.b.y - f.a.y) / L };
      const t = (k.x - f.a.x) * u.x + (k.y - f.a.y) * u.y, w = Math.abs((k.x - f.a.x) * -u.y + (k.y - f.a.y) * u.x);
      const g = Math.max(0, -t, t - L) + Math.max(0, w - c.width / 2);
      if (g < gap) { gap = g; best = i; }
    });
    if (best >= 0 && gap < TOL + 0.5) flights[best]!.push(id);
  }
  return { flights, landings };
}

/**
 * The stairs the sheets design for each stair or ramp of the Building mode, a flight at a time with
 * the landing at each end as its own: a flight of steps as the stair it is, a ramp's run as a stair
 * with no steps. Built with plates, each flight is cast with what it lands on and keeps the desk's
 * stair linked to its plates, the landings added; put as loads, the whole walk was solved as one
 * simple span, and so are its flights here. Ramps a group of their own designs as slab panels are
 * left to those.
 */
export function circulationDemands(c: CirculationInput, m: CirculationModel): { demands: StairDemand[]; desk: Set<string>; quads: Set<number> } {
  const out: StairDemand[] = [], desk = new Set<string>(), quads = new Set<number>();
  if (!c.asLoads && c.kind === 'ramp') return { demands: out, desk, quads };
  const parts = c.asLoads ? null : assign(c, m);
  const thick = (ids: readonly number[]) => ids.map((id) => m.quads.get(id)?.thickness).filter((t): t is number => t !== undefined && t > 0);
  const many = c.flights.length > 1;
  c.flights.forEach((f, i) => {
    const own = parts?.flights[i] ?? [];
    if (parts && !own.length) return;
    const before = i > 0 ? c.landings[i - 1] : undefined, after = c.landings[i];
    const landingQuads = parts ? [...(i > 0 ? parts.landings[i - 1] ?? [] : []), ...(parts.landings[i] ?? [])] : [];
    const entry = m.entries.find((e) => (e.analysisQuads ?? []).some((q) => own.includes(q)));
    const rise = Math.abs(f.zB - f.zA);
    const ramp = f.kind === 'ramp';
    const steps = ramp ? 2 : Math.max(2, f.risers ?? Math.round(rise / 0.175));
    const flightT = thick(own), landingT = thick(landingQuads);
    const waist = c.asLoads?.waist ?? (flightT.length ? Math.min(...flightT) : entry?.waist ?? 0.15);
    const fromLayout: StairDesignSpec = {
      riser: ramp ? rise / 2 : f.riser ?? rise / steps, tread: ramp ? f.length : f.tread ?? f.length / (steps - 1), steps, waist, width: c.width,
      landingBottom: 0, landingTop: 0, ends: c.asLoads ? 'simple' : 'monolithic', finishes: 1, live: c.asLoads?.live ?? c.live ?? m.live,
      ...(ramp ? { ramp: true as const } : {}),
    };
    const base: StairDesignSpec = entry && !ramp ? { ...fromLayout, riser: entry.riser, tread: entry.tread, steps: entry.steps, waist: entry.waist, ends: entry.ends, finishes: entry.finishes, live: entry.live } : fromLayout;
    const spec: StairDesignSpec = {
      ...base, landingBottom: before ? landingDepth(f, before) : 0, landingTop: after ? landingDepth(f, after) : 0,
      ...(landingT.length && Math.min(...landingT) !== waist ? { landingThickness: Math.min(...landingT) } : {}),
    };
    const distinct = (ts: number[]) => [...new Set(ts.map((t) => Math.round(t * 1e4) / 1e4))].sort((a, b) => a - b);
    const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) || 1, up = f.zB >= f.zA;
    const foot = up ? f.a : f.b, dir = up ? { x: (f.b.x - f.a.x) / L, y: (f.b.y - f.a.y) / L } : { x: (f.a.x - f.b.x) / L, y: (f.a.y - f.b.y) / L };
    const z = Math.min(f.zA, f.zB);
    if (entry) desk.add(entry.id);
    for (const q of [...own, ...landingQuads]) quads.add(q);
    out.push({
      key: entry ? `stair:${entry.id}` : `stair:c${c.id}-${i}`, name: many ? `${c.name}-${i + 1}` : c.name, ...(m.levelAt ? { level: m.levelAt(z) } : {}),
      source: 'model', spec, place: { x: foot.x, y: foot.y, z, dir }, quads: [...own, ...landingQuads], group: c.id,
      ...(distinct(flightT).length > 1 || distinct(landingT).length > 1 ? { mixedThicknesses: { flight: distinct(flightT), landings: distinct(landingT) } } : {}),
      presumed: [...(entry ? [] : ['rcSheets.stair.presumedLoads']), ...(c.asLoads ? ['rcSheets.stair.asLoadsSpan'] : [])],
    });
  });
  return { demands: out, desk, quads };
}
