import type { MultiPolygon } from 'polygon-clipping';
import { modelStore } from '../../store/model.svelte';
import { slabOutlines, type SlabOutline } from '../../model/building/slab-outlines';
import { slabSides } from '../../model/building/slab-on-plan';
import { beamsAtLevel, columnsAtLevel } from '../../model/building/draw-on-plan';
import { wallsAtLevel } from '../../model/building/plan-supports';
import { BULKHEAD_M } from '../../plan-reading/bulkhead';
import type { KeptWell, PlannedStair } from './plan-stairs';
import { area, coverShare, intersection, NOISE_AREA } from './stair-wells';

/** Clear height over a stair's head under which a slab above it is reported: the model's reference, not a code check, m. */
export const HEADROOM_REF = 2.0;
/** Share of a roof stair's well a bulkhead must cover to count as covering it. */
const COVERED = 0.98;
/** How far a bulkhead's beam may end from the column or wall that carries it down, m. */
const ON_SUPPORT = 0.3;
/** How far past a flight's head (and before its foot) a floor must be to step on to: past the reach a placed stair may be carried to its support, m. */
const STEP_OFF = 0.5;

const f2 = (v: number) => (Math.round(v * 100) / 100).toFixed(2);

function slabRegion(o: SlabOutline): MultiPolygon {
  return [[o.pts.map((p) => [p.x, p.y] as [number, number]), ...o.holes.map((h) => h.map((p) => [p.x, p.y] as [number, number]))]];
}

/**
 * What a stair that climbs on to the roof found over it once placed: `asked` is what the request
 * wanted; `covered` when slabs cover its whole well and every side of the lowest rests on beams or
 * walls carried down to the roof; `incomplete` otherwise, with the causes. `clearM` is measured from
 * the roof to the underside of the lowest slab over the well; `asAsked` when that slab stands the
 * 2.40 m above the roof the request asked for (a reference given to the model, not a code check).
 */
export interface RoofExit {
  stair: number;
  asked: true;
  status: 'covered' | 'incomplete';
  share: number;
  clearM: number | null;
  asAsked: boolean;
  carried: boolean;
  causes: string[];
}

/** Whether a column comes down from `at` on level `z`, or a wall standing on the roof runs under it. */
function reachesDown(z: number, roofZ: number, at: { x: number; y: number }): boolean {
  const column = columnsAtLevel(z).some((c) => {
    const e = modelStore.elements.get(c.element);
    const other = e ? modelStore.nodes.get(e.nodeI === c.node ? e.nodeJ : e.nodeI) : undefined;
    return other && (other.z ?? 0) < z - 1e-6 && Math.hypot(c.footprint.center.x - at.x, c.footprint.center.y - at.y) <= ON_SUPPORT;
  });
  if (column) return true;
  return wallsAtLevel(z).some((w) => {
    const L = Math.hypot(w.B.x - w.A.x, w.B.y - w.A.y) || 1;
    const t = Math.max(0, Math.min(1, ((at.x - w.A.x) * (w.B.x - w.A.x) + (at.y - w.A.y) * (w.B.y - w.A.y)) / (L * L)));
    const d = Math.hypot(at.x - w.A.x - t * (w.B.x - w.A.x), at.y - w.A.y - t * (w.B.y - w.A.y));
    return d <= w.width / 2 + ON_SUPPORT && wallsAtLevel(roofZ).some((v) => v.name === w.name);
  });
}

/** Whether every side of the slab rests on a beam or a wall, and each such beam ends on a column or wall that reaches down to the roof. */
function carriedDown(o: SlabOutline, roofZ: number): { carried: boolean; causes: string[] } {
  const causes: string[] = [];
  const sides = slabSides(o);
  const free = sides.filter((s) => s.support === 'free' || s.support === 'slab').length;
  if (free) causes.push(`${free} of its ${sides.length} sides rest on no beam or wall`);
  const same = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6;
  const beams = beamsAtLevel(o.z).filter((bm) => sides.some((s) => s.support === 'beam' && s.line && same(s.line.a, bm.a) && same(s.line.b, bm.b)));
  const loose = beams.flatMap((bm) => [bm.a, bm.b]).filter((p) => !reachesDown(o.z, roofZ, p)).length;
  if (loose) causes.push(`${loose} beam ends carry down to no column or wall standing on the roof`);
  return { carried: !causes.length, causes };
}

export type PlacedSlab = { o: SlabOutline; region: MultiPolygon };
export const placedSlabs = (): PlacedSlab[] => slabOutlines().map((o) => ({ o, region: slabRegion(o) }));

/** Each slab left over a stair's well on a level it climbs through, named with its level and the area it covers. */
export function slabsOverWell(stair: string, well: MultiPolygon, bottomZ: number, topZ: number, slabs: readonly PlacedSlab[] = placedSlabs()): string[] {
  return slabs.flatMap((s) => {
    if (s.o.z <= bottomZ + 1e-6 || s.o.z > topZ + 1e-6) return [];
    const a = area(intersection(s.region, well));
    return a > NOISE_AREA ? [`${stair}: slab ${s.o.name} at ${f2(s.o.z)} m still lies over ${f2(a)} m² of its well`] : [];
  });
}

/**
 * The stairs as placed, read back from the model: a slab left over a well on a level the stair
 * climbs through, a slab too low over its head, and for a stair on to the roof what covers it.
 * `problems` are what makes the building other than asked; they are errors, never notes.
 */
export function checkPlacedStairs(stairs: readonly PlannedStair[], kept: readonly KeptWell[], built: ReadonlySet<number>, roofZ: number | null, baseZ: number | null = null): { problems: string[]; exits: RoofExit[] } {
  const problems: string[] = [];
  const exits: RoofExit[] = [];
  const slabs = placedSlabs();
  const over = (well: MultiPolygon, z: number) => slabs.filter((s) => Math.abs(s.o.z - z) < 1e-6 && area(intersection(s.region, well)) > NOISE_AREA);
  for (const p of stairs) {
    if (!built.has(p.i) && !p.confirmed) continue;
    problems.push(...slabsOverWell(`stair ${p.i + 1} (${p.st.bottom}→${p.st.top})`, p.well, p.bottom.z, p.top.z, slabs));
    for (const s of slabs) {
      if (s.o.z <= p.top.z + 1e-6) continue;
      const clear = s.o.z - s.o.depth - p.top.z;
      if (clear < HEADROOM_REF - 1e-6 && area(intersection(s.region, p.well)) > NOISE_AREA) problems.push(`stair ${p.i + 1} (${p.st.bottom}→${p.st.top}): slab ${s.o.name} leaves ${f2(clear)} m clear over where it arrives, under the ${f2(HEADROOM_REF)} m of reference`);
    }
    if (built.has(p.i)) problems.push(...stepOff(p, slabs, baseZ));
    if (p.toRoof && built.has(p.i) && roofZ !== null) exits.push(roofExit(p, slabs.filter((s) => s.o.z > roofZ + 1e-6), roofZ));
  }
  for (const k of kept) for (const s of over(k.well, k.level.z)) problems.push(`the well of the reading's stair from ${k.flight.storey}: slab ${s.o.name} still lies over it on ${k.level.name}`);
  return { problems, exits };
}

/** Whether there is floor to step off on to past the flight's head, and to step on from before its foot unless that is the foundation's level. */
function stepOff(p: PlannedStair, slabs: ReadonlyArray<{ o: SlabOutline; region: MultiPolygon }>, baseZ: number | null): string[] {
  const first = p.layout.flights[0], last = p.layout.flights[p.layout.flights.length - 1];
  if (!first || !last) return [];
  const along = (a: { x: number; y: number }, b: { x: number; y: number }, d: number) => { const L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: b.x + ((b.x - a.x) / L) * d, y: b.y + ((b.y - a.y) / L) * d }; };
  const onFloor = (q: { x: number; y: number }, z: number) => slabs.some((s) => Math.abs(s.o.z - z) < 1e-6 && s.region.some((poly) => inside([q.x, q.y], poly)));
  const out: string[] = [];
  const head = along(last.a, last.b, STEP_OFF);
  if (!onFloor(head, p.top.z)) out.push(`stair ${p.i + 1} (${p.st.bottom}→${p.st.top}): there is no floor on ${p.top.name} to step off on to at its head, ${f2(STEP_OFF)} m past it at ${f2(head.x)}, ${f2(head.y)}`);
  const foot = along(first.b, first.a, STEP_OFF);
  if ((baseZ === null || Math.abs(p.bottom.z - baseZ) > 1e-6) && !onFloor(foot, p.bottom.z)) out.push(`stair ${p.i + 1} (${p.st.bottom}→${p.st.top}): there is no floor on ${p.bottom.name} to step on from at its foot, ${f2(STEP_OFF)} m before it at ${f2(foot.x)}, ${f2(foot.y)}`);
  return out;
}

function inside(p: [number, number], poly: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): boolean {
  let c = false;
  for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i]!, b = r[j]!;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

function roofExit(p: PlannedStair, above: ReadonlyArray<{ o: SlabOutline; region: MultiPolygon }>, roofZ: number): RoofExit {
  const covering = above.filter((s) => area(intersection(s.region, p.well)) > NOISE_AREA).sort((a, b) => a.o.z - b.o.z);
  const share = coverShare(p.well, covering.map((s) => s.region));
  const causes: string[] = [];
  if (!covering.length) causes.push('no slab covers its well');
  else if (share < COVERED) causes.push(`slabs cover ${Math.round(share * 100)}% of its well`);
  const low = covering[0]?.o;
  const clearM = low ? low.z - low.depth - roofZ : null;
  const support = low ? carriedDown(low, roofZ) : { carried: false, causes: [] };
  causes.push(...support.causes);
  return {
    stair: p.i, asked: true, status: covering.length && share >= COVERED && support.carried ? 'covered' : 'incomplete',
    share, clearM, asAsked: !!low && low.z - roofZ >= BULKHEAD_M - 0.05, carried: support.carried, causes,
  };
}

/** One line for the engineer and the AI: what was asked, what was found, what is missing. */
export function exitLine(e: RoofExit, where: string): string {
  const clear = e.clearM === null ? '' : `, ${f2(e.clearM)} m clear over the arrival${e.asAsked ? '' : ` (the request asked for a bulkhead ${f2(BULKHEAD_M)} m above the roof, a reference for the model)`}`;
  if (e.status === 'covered') return `stair ${e.stair + 1} (${where}): exit to the roof asked; bulkhead found over its whole well, resting on supports carried down to the roof${clear}`;
  return `stair ${e.stair + 1} (${where}): exit to the roof asked but incomplete: ${e.causes.join('; ')}${clear}`;
}
