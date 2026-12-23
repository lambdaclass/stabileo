import type { MultiPolygon } from 'polygon-clipping';
import type { Level } from '../../model/grid';
import { layoutCirculation, type CirculationLayout, type CirculationSpec } from '../../model/building/circulation';
import type { ConfirmedReading, ReadStair, UnlaidStair } from '../../plan-reading/stair-study';
import type { PlanBuildingSpec, PlanStair, XY } from './plan-spec';
import { area, difference, grown, intersection, lengthInside, pathLength, union, wellOfLayout, wellOfRings, NOISE_AREA } from './stair-wells';

/** How far a level may lie from a storey of the reading and still be it, m. */
export const SAME_FLOOR = 0.05;
/** How far outside a read stairwell the AI's walking line may stray and still stand on it, m. */
const REACH = 0.5;
/** Laid flights running outside the stair drawn by more than this are reported, m². */
const OUTSIDE = 0.05;

/** What a level of the building is in the reading: one of its storeys, its roof, neither, or a name and a height that point to different storeys. */
export type LevelInReading =
  | { kind: 'storey'; name: string }
  | { kind: 'roof' }
  | { kind: 'none' }
  | { kind: 'contradiction'; byName: string; byHeight: string | null };

export interface PlannedStair {
  i: number;
  st: PlanStair;
  spec: CirculationSpec;
  layout: CirculationLayout;
  bottom: Level;
  top: Level;
  /** The plan it climbs through: the slabs of the levels above its foot up to its head leave it open. */
  well: MultiPolygon;
  /** Its well is the one the engineer confirmed, not only where the AI laid it. */
  confirmed: boolean;
  /** The reading's flight it was laid on. */
  flight: ReadStair | null;
  toRoof: boolean;
  /** Written where the reading draws no stair: built only where no slab of its arrival level covers it. */
  unasked: boolean;
}

/** A confirmed stairwell the AI wrote no stair in: kept open on the level it arrives at, with no flight. */
export interface KeptWell { flight: ReadStair; level: Level; well: MultiPolygon }

export interface StairPlan {
  stairs: PlannedStair[];
  kept: KeptWell[];
  refused: Array<{ i: number; why: string; where: string }>;
  notes: string[];
  /** The reading's flights with none built for them: the building lacks a stair the reading has. */
  missing: string[];
  /** The building's levels' height over the reading's floors, m. */
  offset: number;
  /** The level the reading's roof is, when one of the building's is. */
  roof: Level | null;
}

const p2 = ([x, y]: XY) => ({ x, y });

/**
 * A drawn rectangular well grown to a rectangle that takes in the flights laid past it, so the slab
 * cut round it keeps clean sides (a slab is refused with sides a few centimetres long); any other
 * well joined with the flights as they are.
 */
function enclosing(drawn: MultiPolygon, laid: MultiPolygon): MultiPolygon {
  const pts = drawn.flatMap((p) => p[0]!);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const box = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  if (drawn.length !== 1 || drawn[0]!.length !== 1 || Math.abs(area(drawn) - box) > 1e-6 * Math.max(1, box)) return union([drawn, laid]);
  const all = [...pts, ...laid.flatMap((p) => p[0]!)];
  const ax = all.map((p) => p[0]), ay = all.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...ax), Math.max(...ax), Math.min(...ay), Math.max(...ay)];
  return [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]];
}
const f2 = (v: number) => +v.toFixed(2);

/**
 * The height every building level stands above the reading's floor of the same name: one shift
 * when at least two names agree on it within `SAME_FLOOR`, or one name that agrees with no shift;
 * none otherwise, and a contradiction then shows level by level.
 */
export function verticalOffset(levels: readonly Level[], storeys: ConfirmedReading['storeys']): number {
  const diffs = levels.flatMap((l) => storeys.filter((s) => s.name === l.name).map((s) => l.z - s.elevationM));
  if (diffs.length >= 2 && Math.max(...diffs) - Math.min(...diffs) <= SAME_FLOOR) return [...diffs].sort((a, b) => a - b)[Math.floor(diffs.length / 2)]!;
  if (diffs.length === 1 && Math.abs(diffs[0]!) <= SAME_FLOOR) return diffs[0]!;
  return 0;
}

export function levelInReading(level: Level, reading: ConfirmedReading, offset: number): LevelInReading {
  const byName = reading.storeys.find((s) => s.name === level.name) ?? null;
  const at = (z: number) => Math.abs(level.z - (z + offset)) <= SAME_FLOOR;
  const byHeight = reading.storeys.find((s) => at(s.elevationM)) ?? null;
  const roof = reading.roofM !== null && at(reading.roofM);
  if (byName && (!byHeight || byHeight.name !== byName.name)) return { kind: 'contradiction', byName: byName.name, byHeight: byHeight?.name ?? (roof ? 'the roof' : null) };
  if (byHeight) return { kind: 'storey', name: byHeight.name };
  return roof ? { kind: 'roof' } : { kind: 'none' };
}

const sameStorey = (x: LevelInReading, storey: string | null) => (storey === null ? x.kind === 'roof' : x.kind === 'storey' && x.name === storey);
const nameOf = (x: LevelInReading) => (x.kind === 'storey' ? x.name : x.kind === 'roof' ? 'the roof' : 'no storey of the reading');

const HELD: Record<'declined' | 'arrives' | 'doubt', string> = {
  declined: 'the engineer said this stair climbs no further than the top storey',
  arrives: 'on the top storey this is the flight arriving from below; the reading has no flight from it on to the roof',
  doubt: 'the reading leaves undecided whether this stair climbs on to the roof, so the roof stays closed until the engineer ticks "Climbs to the roof"',
};

function spec(st: PlanStair, z0: number, z1: number): CirculationSpec {
  const risers = st.risers ? Object.fromEntries(st.risers.flatMap((r, k) => (r === null ? [] : [[k, r] as const]))) : undefined;
  return {
    path: st.path.map(p2), width: st.width, zFrom: z0, zTo: z1, riserTarget: 0.175, maxSlope: 0.08,
    ...(risers && Object.keys(risers).length ? { risers } : {}), ...(st.landingRun !== undefined ? { landingRun: st.landingRun } : {}),
  };
}

function onFlight(st: PlanStair, r: ReadStair): PlanStair {
  return {
    path: r.path.map((p) => [p[0], p[1]] as XY), width: r.width, bottom: st.bottom, top: st.top, plates: st.plates, landing: st.landing,
    ...(r.risers ? { risers: r.risers } : {}), ...(r.landingRun !== null ? { landingRun: r.landingRun } : {}),
  };
}

/** How much of the walking line stands on each well, longest first; a line stands on a well when half of it lies within `REACH` of it (`reach`, the well grown by it). */
function standsOn<T>(path: readonly XY[], wells: ReadonlyArray<{ of: T; reach: MultiPolygon }>): Array<{ of: T; inside: number }> {
  const total = pathLength(path);
  if (total < 1e-9) return [];
  return wells
    .map((w) => ({ of: w.of, inside: lengthInside(path, w.reach) }))
    .filter((x) => x.inside * 2 >= total - 1e-9)
    .sort((a, b) => b.inside - a.inside);
}

/**
 * The stairs the AI wrote, laid on the confirmed reading: each on the flight of the storey it climbs
 * from, one storey up to where that flight arrives, with the well it climbs through; refused when
 * its levels, its storey or its arrival disagree with the reading, or when it stands on two flights
 * alike. Decided before anything is placed, so the order the AI wrote things in changes nothing.
 */
export function planStairsOnReading(s: PlanBuildingSpec, levels: readonly Level[], reading: ConfirmedReading): StairPlan {
  const byName = new Map(levels.map((l) => [l.name, l]));
  const index = new Map(levels.map((l, k) => [l.name, k]));
  const offset = verticalOffset(levels, reading.storeys);
  const where = (levels.map((l) => [l.name, levelInReading(l, reading, offset)] as const));
  const res = new Map(where);
  const plan: StairPlan = { stairs: [], kept: [], refused: [], notes: [], missing: [], offset, roof: levels.find((l) => res.get(l.name)!.kind === 'roof') ?? null };
  if (Math.abs(offset) > 1e-9) plan.notes.push(`the levels stand ${f2(offset)} m above the reading's floors of the same name; heights were compared with that shift`);
  const reachOf = <T>(of: T, well: MultiPolygon) => ({ of, well, reach: grown(well, REACH) });
  const flights = reading.flights.map((f) => reachOf(f, wellOfRings(f.wellShape)));
  const held = reading.top.filter((t) => t.roof !== 'asked' && t.roof !== 'inferred').map((t) => reachOf(t, wellOfRings(t.well)));
  const unlaid = reading.unlaid.map((u) => reachOf(u, wellOfRings([u.outline])));
  const used = new Set<string>();

  s.stairs.forEach((drawn, i) => {
    const bottom = byName.get(drawn.bottom)!, top = byName.get(drawn.top)!;
    const at = `${drawn.bottom}→${drawn.top} from ${f2(drawn.path[0]![0])}, ${f2(drawn.path[0]![1])}`;
    const refuse = (why: string) => plan.refused.push({ i, why: `not built: ${why}`, where: at });
    const from = res.get(drawn.bottom)!, to = res.get(drawn.top)!;
    for (const [name, x] of [[drawn.bottom, from], [drawn.top, to]] as const) {
      if (x.kind === 'contradiction') { refuse(`level ${name} bears the name of the reading's ${x.byName} but stands at the height of ${x.byHeight ?? 'none of its storeys'}`); return; }
    }
    const onRead = standsOn(drawn.path, flights);
    const onHeld = standsOn(drawn.path, held);
    const onUnlaid = standsOn(drawn.path, unlaid);
    if (!onRead.length && !onHeld.length && !onUnlaid.length) {
      const st = drawn, sp = spec(st, bottom.z, top.z), layout = layoutCirculation(sp);
      plan.stairs.push({ i, st, spec: sp, layout, bottom, top, well: wellOfLayout(layout, st.width), confirmed: false, flight: null, toRoof: false, unasked: true });
      return;
    }
    const mine = onRead.filter((c) => from.kind === 'storey' && c.of.storey === from.name);
    if (!mine.length) {
      const h = onHeld.find((c) => from.kind === 'storey' && c.of.storey === from.name);
      if (h) { refuse(HELD[h.of.roof as keyof typeof HELD]); return; }
      const u = onUnlaid.find((c) => from.kind === 'storey' && c.of.storey === from.name);
      if (u) { planUnlaid(plan, i, drawn, bottom, top, u.of, res, index, refuse); return; }
      refuse(`the confirmed reading has no stair climbing from ${nameOf(from)} here`);
      return;
    }
    if (mine.length > 1 && mine[0]!.inside - mine[1]!.inside < 1e-6) { refuse(`it stands on two stairs of the reading climbing from ${nameOf(from)} alike, so which one it is cannot be told`); return; }
    const flight = mine[0]!.of;
    if (index.get(drawn.top)! !== index.get(drawn.bottom)! + 1) { refuse(`it climbs past ${levels[index.get(drawn.bottom)! + 1]!.name}; a stair of the reading climbs one storey`); return; }
    if (!sameStorey(to, flight.toStorey)) { refuse(`the reading's stair from ${flight.storey} arrives at ${flight.toStorey ?? 'the roof'}, not at ${nameOf(to)}`); return; }
    if (used.has(`${flight.key}@${flight.storey}`)) { refuse(`the reading's stair from ${flight.storey} is already written once`); return; }
    used.add(`${flight.key}@${flight.storey}`);
    const st = onFlight(drawn, flight), sp = spec(st, bottom.z, top.z), layout = layoutCirculation(sp);
    const laid = wellOfLayout(layout, st.width), drawnWell = wellOfRings(flight.wellShape);
    const outside = area(difference(laid, drawnWell));
    if (outside > OUTSIDE) plan.notes.push(`stair ${i + 1} (${at}): its flights as laid run ${f2(outside)} m² outside the stair drawn; that part is left open too`);
    plan.stairs.push({ i, st, spec: sp, layout, bottom, top, well: outside > NOISE_AREA ? enclosing(drawnWell, laid) : drawnWell, confirmed: true, flight, toRoof: !!flight.toRoof, unasked: false });
  });

  for (const f of reading.flights) {
    if (used.has(`${f.key}@${f.storey}`)) continue;
    const level = levels.find((l) => sameStorey(res.get(l.name)!, f.toStorey));
    if (!level) {
      plan.missing.push(`the reading's stair from ${f.storey} to ${f.toStorey ?? 'the roof'} has no flight built: no level of the building is ${f.toStorey ?? 'the roof'} of the reading, by its name and height`);
      continue;
    }
    plan.kept.push({ flight: f, level, well: wellOfRings(f.wellShape) });
    plan.missing.push(`the reading's stair from ${f.storey} to ${f.toStorey ?? 'the roof'} has no flight built (not written, or refused above): its well is kept open on ${level.name}, with no flight in it`);
  }
  return plan;
}

function planUnlaid(plan: StairPlan, i: number, drawn: PlanStair, bottom: Level, top: Level, u: UnlaidStair, res: ReadonlyMap<string, LevelInReading>, index: ReadonlyMap<string, number>, refuse: (why: string) => void): void {
  if (index.get(drawn.top)! !== index.get(drawn.bottom)! + 1) { refuse(`it climbs more than one storey; a stair of the reading climbs one`); return; }
  if (!sameStorey(res.get(drawn.top)!, u.toStorey)) { refuse(`the stair drawn on ${u.storey} arrives at ${u.toStorey ?? 'the roof'}, not at ${nameOf(res.get(drawn.top)!)}`); return; }
  const sp = spec(drawn, bottom.z, top.z), layout = layoutCirculation(sp);
  plan.stairs.push({ i, st: drawn, spec: sp, layout, bottom, top, well: union([wellOfRings([u.outline]), wellOfLayout(layout, drawn.width)]), confirmed: true, flight: null, toRoof: u.toStorey === null, unasked: false });
}

/** A slab outline of the building, by the slab the AI wrote and its level. */
export interface SlabRing { i: number; level: Level; ring: Array<[number, number]> }

/**
 * The stairs written where the reading draws none whose arrival a slab covers: refused, with no
 * hole cut for them, whatever order the slabs come in.
 */
export function unaskedUnderSlabs(plan: StairPlan, rings: readonly SlabRing[]): Set<number> {
  const out = new Set<number>();
  for (const p of plan.stairs) {
    if (!p.unasked) continue;
    const over = rings.some((r) => Math.abs(r.level.z - p.top.z) < 1e-6 && area(intersection([[r.ring]], p.well)) > NOISE_AREA);
    if (over) { out.add(p.i); plan.refused.push({ i: p.i, why: `not built: a slab of ${p.top.name} lies over its flights, and the reading draws no stair there to open it`, where: `${p.st.bottom}→${p.st.top} from ${f2(p.st.path[0]![0])}, ${f2(p.st.path[0]![1])}` }); }
  }
  return out;
}

/** The wells each slab of `level` leaves open: those of the stairs arriving at it or climbing through it, and the confirmed ones kept. */
export function wellsAt(plan: StairPlan, level: Level, refused: ReadonlySet<number>): MultiPolygon[] {
  return [
    ...plan.stairs.filter((p) => !refused.has(p.i) && level.z > p.bottom.z + 1e-6 && level.z <= p.top.z + 1e-6).map((p) => p.well),
    ...plan.kept.filter((k) => k.level.id === level.id).map((k) => k.well),
  ];
}

