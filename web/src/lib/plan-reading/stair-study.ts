import polygonClipping, { type MultiPolygon, type Polygon } from 'polygon-clipping';
import { readingFrames } from './align';
import { bbox, expandLevels } from './geometry';
import { stairFootprint, stairLayout, stairRise, stairWalk, type StairLayout, type StairRise } from './stairs';
import type { PlanReading, PlanSheet, Pt, RegionItem } from './types';

/** A stair as the model lays it, in the reading's frame, climbing from `storey` (at `elevationM`) to `toStorey`, or on to the roof. */
export interface ReadStair {
  /** `sheetId:regionId`: a region's id is only unique on its own sheet. */
  key: string;
  regionId: string;
  sheetId: string;
  storey: string;
  elevationM: number;
  /** The storey it arrives at, by name; null on to the roof. */
  toStorey: string | null;
  topElevationM: number;
  toRoof?: boolean;
  shape: StairLayout['shape'];
  by: StairLayout['by'];
  path: Pt[];
  width: number;
  /** Per side of the walking line, when the steps drawn give a riser the storey can take. */
  risers: Array<number | null> | null;
  landingRun: number | null;
  landings: Pt[][];
  /** The box around its well, for the request. */
  well: { min: Pt; max: Pt };
  /** Its well as drawn: the stair's outline joined with its landings, outer rings only. */
  wellShape: Pt[][];
  rise: StairRise;
}

/**
 * Whether the top storey's stair climbs on to the roof: `asked` or `declined` by the engineer;
 * `inferred` when the plans leave no doubt that it starts there; `arrives` when it is the flight
 * from the storey below landing; `doubt` when the plans cannot tell, and the roof stays closed.
 */
export type RoofIntent = 'asked' | 'inferred' | 'declined' | 'arrives' | 'doubt';
export type RoofWhy = 'edit' | 'oneStorey' | 'outline' | 'typical' | 'below' | 'noPlanBelow' | 'notAligned' | 'noneBelow';

export interface TopStair { key: string; regionId: string; sheetId: string; storey: string; roof: RoofIntent; why: RoofWhy; well: Pt[][] }

/** A flight from `storey` arriving at `above`, whose plan shows no stair there (`noStair`), cannot be laid over it (`notAligned`), or is missing (`noPlan`). */
export interface StairGap { key: string; storey: string; above: string; why: 'noStair' | 'noPlan' | 'notAligned' }

/** A stair drawn whose flights could not be read: its outline still marks where a stair climbs from `storey` to `toStorey` (null: the roof). */
export interface UnlaidStair { key: string; storey: string; toStorey: string | null; outline: Pt[] }

export interface StairStudy {
  flights: ReadStair[];
  top: TopStair[];
  gaps: StairGap[];
  unlaid: UnlaidStair[];
  storeys: Array<{ name: string; elevationM: number; heightM: number }>;
  roofM: number | null;
}

export const stairKey = (sheetId: string, regionId: string): string => `${sheetId}:${regionId}`;

const RISER_TAKEN: [number, number] = [0.13, 0.2];
/** Shared area, as a share of the smaller well, past which two wells on consecutive storeys may be one stairwell. */
const SAME_WELL = 0.25;
/** How far the head of a flight may lie from the well above and still land in it, m. */
const LANDS_WITHIN = 0.3;

const ring = (pts: readonly Pt[]): Array<[number, number]> => pts.map((p) => [p[0], p[1]] as [number, number]);

function ringArea(r: ReadonlyArray<readonly [number, number]>): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) { const p = r[i]!, q = r[(i + 1) % r.length]!; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}
const mpArea = (m: MultiPolygon) => m.reduce((s, p) => s + ringArea(p[0]!) - p.slice(1).reduce((h, r) => h + ringArea(r), 0), 0);
const asMulti = (rings: readonly Pt[][]): MultiPolygon => rings.map((r) => [ring(r)] as Polygon);

function wellOf(layout: StairLayout, region: RegionItem, at: (p: Pt) => Pt): Pt[][] {
  const parts: Polygon[] = [[ring(region.outline.map(at))], ...layout.landings.map((l) => [ring(l.map(at))] as Polygon)];
  const u = polygonClipping.union(parts[0]!, ...parts.slice(1));
  return u.map((p) => p[0]!.slice(0, -1).map(([x, y]) => [x, y] as Pt));
}

/** Flights guessed from an outline that is no rectangle can run out of it, over the room beside; laid only when they keep within it, m². */
const GUESS_OUTSIDE = 0.05;

/** A layout guessed from the outline alone, kept only when its flights and landings stay within the outline drawn. */
function fits(layout: StairLayout | null, region: RegionItem, at: (p: Pt) => Pt): StairLayout | null {
  if (!layout || layout.by !== 'outline') return layout;
  const flights = layout.flights.map((f): Polygon => {
    const a = at(f.foot), b = at(f.head), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const n = [(-(b[1] - a[1]) / L) * f.width / 2, ((b[0] - a[0]) / L) * f.width / 2] as const;
    return [[[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]];
  });
  const parts = [...flights, ...layout.landings.map((l) => [ring(l.map(at))] as Polygon)];
  const laid = polygonClipping.union(parts[0]!, ...parts.slice(1));
  return mpArea(polygonClipping.difference(laid, [[ring(region.outline.map(at))]])) > GUESS_OUTSIDE ? null : layout;
}

/** How a stair is climbed as the reading lays it: its layout, unless one guessed from its outline runs out of it. */
export function laidLayout(sheet: PlanSheet, region: RegionItem): StairLayout | null {
  const k = sheet.scale.metresPerUnit;
  return k ? fits(stairLayout(sheet, region), region, (p) => [p[0] * k, p[1] * k]) : null;
}

/** Whether two wells share enough to be one stairwell on two storeys: an indication, confirmed by `lands`. */
function overlaps(a: readonly Pt[][], b: readonly Pt[][]): boolean {
  const shared = mpArea(polygonClipping.intersection(asMulti(a), asMulti(b)));
  return shared > 0 && shared >= SAME_WELL * Math.min(mpArea(asMulti(a)), mpArea(asMulti(b)));
}

function distToRing(p: Pt, r: readonly Pt[]): number {
  let best = Infinity;
  for (let i = 0; i < r.length; i++) {
    const a = r[i]!, b = r[(i + 1) % r.length]!, dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return best;
}

function insideRing(p: Pt, r: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i]!, b = r[j]!;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** Whether the head of `flight` lands within `well`: the stair below arrives in it. */
function lands(flight: readonly Pt[], well: readonly Pt[][]): boolean {
  const head = flight[flight.length - 1]!;
  return well.some((r) => insideRing(head, r) || distToRing(head, r) <= LANDS_WITHIN);
}

/** The sheets placed in the building's frame with a placement the engineer or the grid settled. */
function trustedFrames(r: PlanReading): Set<string> {
  const lowest = [...r.levels].sort((a, b) => a.elevationM - b.elevationM).map((l) => r.sheets.find((s) => s.id === l.sheetId && s.scale.metresPerUnit)).find(Boolean);
  const out = new Set<string>();
  for (const s of r.sheets) if (s.id === lowest?.id || (s.align && (s.align.sure || s.align.checked))) out.add(s.id);
  return out;
}

interface Drawn { key: string; region: RegionItem; sheet: PlanSheet; layout: StairLayout | null; well: Pt[][]; path: Pt[] | null }

/**
 * The stairs of a reading, storey by storey: each flight drawn climbs from its storey to the next;
 * on the top storey's plan, whether a stair goes on to the roof, as the engineer said or the plans
 * show beyond doubt; where a flight lands on a storey whose plan does not show it arriving.
 */
export function studyStairs(r: PlanReading): StairStudy {
  const frames = readingFrames(r);
  const trusted = trustedFrames(r);
  const floors = expandLevels(r.levels);
  const top = floors.length - 1;
  const bySheet = new Map<string, { sheet: PlanSheet; stairs: Drawn[] }>();
  const drawnOn = floors.map((floor) => {
    const sheet = r.sheets.find((s) => s.id === floor.sheetId && s.scale.metresPerUnit);
    if (!sheet) return null;
    const known = bySheet.get(sheet.id);
    if (known) return known;
    const at = frames.get(sheet.id)!;
    const drawn = {
      sheet,
      stairs: sheet.items.flatMap((i): Drawn[] => {
        if (i.kind !== 'stair' || i.outline.length < 3) return [];
        const layout = fits(stairLayout(sheet, i), i, at);
        const well = layout ? wellOf(layout, i, at) : [i.outline.map(at)];
        return [{ key: stairKey(sheet.id, i.id), region: i, sheet, layout, well, path: layout ? stairWalk(layout, at).path : null }];
      }),
    };
    bySheet.set(sheet.id, drawn);
    return drawn;
  });
  const comparable = (a: PlanSheet, b: PlanSheet) => a.id === b.id || (trusted.has(a.id) && trusted.has(b.id));

  const study: StairStudy = { flights: [], top: [], gaps: [], unlaid: [], storeys: floors.map((f) => ({ name: f.name, elevationM: f.elevationM, heightM: f.heightM })), roofM: floors.length ? floors[top]!.elevationM + floors[top]!.heightM : null };
  floors.forEach((floor, n) => {
    const here = drawnOn[n];
    if (!here) return;
    const at = frames.get(here.sheet.id)!;
    for (const d of here.stairs) {
      let roof = false;
      if (n === top) {
        const t = topIntent(d, n, floors.length, drawnOn, comparable);
        study.top.push({ key: d.key, regionId: d.region.id, sheetId: here.sheet.id, storey: floor.name, ...t, well: d.well });
        if (t.roof !== 'asked' && t.roof !== 'inferred') continue;
        roof = true;
      } else {
        const gap = gapAbove(d, drawnOn[n + 1] ?? null, comparable);
        if (gap) study.gaps.push({ key: d.key, storey: floor.name, above: floors[n + 1]!.name, why: gap });
      }
      const layout = d.layout;
      if (!layout) { study.unlaid.push({ key: d.key, storey: floor.name, toStorey: roof ? null : floors[n + 1]!.name, outline: d.region.outline.map(at) }); continue; }
      const walk = stairWalk(layout, at);
      const rise = stairRise(layout, floor.heightM, here.sheet.scale.metresPerUnit!);
      const taken = layout.by === 'drawing' && rise.riser >= RISER_TAKEN[0] && rise.riser <= RISER_TAKEN[1];
      const fp = stairFootprint(layout, d.region);
      study.flights.push({
        key: d.key, regionId: d.region.id, sheetId: here.sheet.id, storey: floor.name, elevationM: floor.elevationM,
        toStorey: roof ? null : floors[n + 1]!.name, topElevationM: floor.elevationM + floor.heightM, ...(roof ? { toRoof: true } : {}),
        shape: layout.shape, by: layout.by, path: walk.path, width: walk.width, risers: taken ? walk.risers : null, landingRun: walk.landingRun,
        landings: layout.landings.map((l) => l.map(at)), well: bbox(([fp.min, fp.max, [fp.min[0], fp.max[1]], [fp.max[0], fp.min[1]]] as Pt[]).map(at)), wellShape: d.well, rise,
      });
    }
  });
  return study;
}

function topIntent(d: Drawn, n: number, storeys: number, drawnOn: ReadonlyArray<{ sheet: PlanSheet; stairs: Drawn[] } | null>, comparable: (a: PlanSheet, b: PlanSheet) => boolean): { roof: RoofIntent; why: RoofWhy } {
  const edit = d.region.stairEdit?.toRoof;
  if (edit !== undefined) return { roof: edit ? 'asked' : 'declined', why: 'edit' };
  if (storeys === 1) return d.layout?.by === 'drawing' ? { roof: 'inferred', why: 'oneStorey' } : { roof: 'doubt', why: 'outline' };
  const below = drawnOn[n - 1] ?? null;
  if (!below) return { roof: 'doubt', why: 'noPlanBelow' };
  if (below.sheet.id === d.sheet.id) return { roof: 'arrives', why: 'typical' };
  if (!comparable(below.sheet, d.sheet)) return { roof: 'doubt', why: 'notAligned' };
  const arriving = below.stairs.filter((b) => b.path && overlaps(b.well, d.well) && lands(b.path, d.well));
  return arriving.length ? { roof: 'arrives', why: 'below' } : { roof: 'doubt', why: 'noneBelow' };
}

function gapAbove(d: Drawn, above: { sheet: PlanSheet; stairs: Drawn[] } | null, comparable: (a: PlanSheet, b: PlanSheet) => boolean): StairGap['why'] | null {
  if (!above) return 'noPlan';
  if (above.sheet.id === d.sheet.id) return null;
  if (!comparable(above.sheet, d.sheet)) return 'notAligned';
  return above.stairs.some((a) => overlaps(a.well, d.well) && d.path && lands(d.path, a.well)) ? null : 'noStair';
}

/** Every flight of the reading, once per storey it climbs from. */
export function readStairs(r: PlanReading): ReadStair[] {
  return studyStairs(r).flights;
}

/** What the top storey's plan says of each stair on it and the roof, by `stairKey`. */
export function roofIntents(r: PlanReading): Map<string, TopStair> {
  return new Map(studyStairs(r).top.map((t) => [t.key, t]));
}

/**
 * What a building drawn from a confirmed reading must keep to, carried with the request it was sent
 * in: the flights and where each climbs, what the top storey's stairs do at the roof, the stairs
 * drawn whose flights were not read, and the storeys' heights.
 */
export interface ConfirmedReading {
  id: string;
  flights: ReadStair[];
  top: TopStair[];
  unlaid: UnlaidStair[];
  storeys: StairStudy['storeys'];
  roofM: number | null;
}

let readingSeq = 0;

export function confirmedReading(r: PlanReading): ConfirmedReading {
  const s = studyStairs(r);
  return { id: `${r.confirmedAt ?? 'reading'}#${++readingSeq}`, flights: s.flights, top: s.top, unlaid: s.unlaid, storeys: s.storeys, roofM: s.roofM };
}
