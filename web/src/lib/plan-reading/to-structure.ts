import { readingFrames } from './align';
import { area, bbox, centroid, expandLevels } from './geometry';
import { stairFootprint, stairLayout, stairRise, stairWalk, type StairLayout, type StairRise } from './stairs';
import type { PlanReading, PlanSheet, Pt, RegionItem } from './types';

const MAX_WALLS = 160;
const MAX_ROOMS = 60;
const f2 = (v: number) => (Math.round(v * 100) / 100).toFixed(2);

export function sheetFrame(sheet: PlanSheet): ((p: Pt) => Pt) | null {
  const k = sheet.scale.metresPerUnit;
  if (!k) return null;
  const flip = sheet.source.kind !== 'dxf';
  const raw = (p: Pt): Pt => [p[0] * k, (flip ? -p[1] : p[1]) * k];
  const walls = sheet.items.flatMap((i) => (i.kind === 'wall' ? [raw(i.a), raw(i.b)] : 'outline' in i && i.kind === 'room' ? i.outline.map(raw) : []));
  const all = walls.length ? walls : sheet.items.flatMap((i) => ('outline' in i ? i.outline : i.kind === 'column' ? [i.at] : [i.a, i.b])).map(raw);
  if (!all.length) return raw;
  const o = bbox(all).min;
  return (p: Pt) => { const q = raw(p); return [q[0] - o[0], q[1] - o[1]]; };
}

const pts = (list: Pt[]) => list.map((p) => `${f2(p[0])},${f2(p[1])}`).join(' ');

/** A stair as the model lays it, in the reading's frame, for the storey `storey` that climbs from its plan, at `elevationM`. */
export interface ReadStair {
  regionId: string;
  sheetId: string;
  storey: string;
  elevationM?: number;
  /** It climbs from the top storey on to the roof. */
  toRoof?: boolean;
  shape: StairLayout['shape'];
  by: StairLayout['by'];
  path: Pt[];
  width: number;
  /** Per side of the walking line, when the steps drawn give a riser the storey can take. */
  risers: Array<number | null> | null;
  landingRun: number | null;
  landings: Pt[][];
  well: { min: Pt; max: Pt };
  rise: StairRise;
}

const RISER_TAKEN: [number, number] = [0.13, 0.2];
/** Floor to slab of a stair bulkhead on the roof: about 2.25 m clear over the last step at the roof's own slab thickness. */
export const BULKHEAD_M = 2.4;

/** Whether two wells share at least a quarter of the smaller: the same stairwell on two storeys. */
function sameWell(a: { min: Pt; max: Pt }, b: { min: Pt; max: Pt }): boolean {
  const w = Math.min(a.max[0], b.max[0]) - Math.max(a.min[0], b.min[0]), h = Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]);
  if (w <= 0 || h <= 0) return false;
  const size = (x: { min: Pt; max: Pt }) => (x.max[0] - x.min[0]) * (x.max[1] - x.min[1]);
  return w * h >= 0.25 * Math.min(size(a), size(b));
}

/**
 * Every stair of the reading, once per storey whose plan shows it, laid out from its steps or its
 * outline. On the top storey's plan a stair that one below already reaches is the flight arriving
 * there, so it climbs no further; one nothing below reaches starts there, so it climbs on to the
 * roof. The engineer's word (`StairEdit.toRoof`) overrides either.
 */
export function readStairs(r: PlanReading): ReadStair[] {
  const frames = readingFrames(r);
  const out: ReadStair[] = [];
  const floors = expandLevels(r.levels);
  floors.forEach((floor, n) => {
    const sheet = r.sheets.find((s) => s.id === floor.sheetId && s.scale.metresPerUnit);
    if (!sheet) return;
    const top = n === floors.length - 1;
    const at = frames.get(sheet.id) ?? sheetFrame(sheet)!;
    for (const region of sheet.items) {
      if (region.kind !== 'stair') continue;
      const layout = stairLayout(sheet, region);
      if (!layout) continue;
      const fp = stairFootprint(layout, region);
      const well = bbox(([fp.min, fp.max, [fp.min[0], fp.max[1]], [fp.max[0], fp.min[1]]] as Pt[]).map(at));
      if (top && !(region.stairEdit?.toRoof ?? !out.some((x) => x.storey !== floor.name && sameWell(x.well, well)))) continue;
      const walk = stairWalk(layout, at);
      const rise = stairRise(layout, floor.heightM, sheet.scale.metresPerUnit!);
      const taken = layout.by === 'drawing' && rise.riser >= RISER_TAKEN[0] && rise.riser <= RISER_TAKEN[1];
      out.push({
        regionId: region.id, sheetId: sheet.id, storey: floor.name, elevationM: floor.elevationM, ...(top ? { toRoof: true } : {}), shape: layout.shape, by: layout.by,
        path: walk.path, width: walk.width, risers: taken ? walk.risers : null, landingRun: walk.landingRun,
        landings: layout.landings.map((l) => l.map(at)), well, rise,
      });
    }
  });
  return out;
}

/** The stairs of the top storey's plan that climb on to the roof, by region id. */
export function roofStairs(r: PlanReading): Set<string> {
  return new Set(readStairs(r).filter((x) => x.toRoof).map((x) => x.regionId));
}

/** The storeys a stair climbs from, by name: all of them while few, else the first and the last. */
function climbsFrom(all: readonly ReadStair[]): string {
  const names = all.map((x) => x.storey);
  const list = names.length <= 6 ? names.join(', ') : `${names[0]} to ${names[names.length - 1]} (${names.length} storeys)`;
  const roof = all.some((x) => x.toRoof) ? `, the last flight from ${names[names.length - 1]} on to the roof` : ', none from the top storey';
  return `climbs from ${list} to the level above${names.length > 1 ? ' each' : ''}${roof}`;
}

function stairLine(all: readonly ReadStair[], region: RegionItem, at: (p: Pt) => Pt): string {
  const s = all[0]!;
  const how = s.by === 'drawing' ? `a ${s.shape === 'straight' ? 'straight flight' : `${s.shape} stair`} read from the steps drawn` : `a ${s.shape === 'straight' ? 'straight flight' : `${s.shape} stair`} guessed from its outline (no steps drawn)`;
  const parts = [
    `  Stair within ${pts(region.outline.map(at))}, ${how}: walking line ${pts(s.path)}, width ${f2(s.width)}`,
    s.risers ? `risers ${s.risers.map((n) => String(n ?? 0)).join(', ')} (${s.rise.risers} of ${f2(s.rise.riser)} m for ${f2(s.rise.heightM)} m)` : '',
    s.landingRun !== null ? `landing_run ${f2(s.landingRun)}` : '',
    ...s.landings.map((l) => `landing ${pts(l)}`),
    `well left open ${pts([s.well.min, s.well.max])}`,
    climbsFrom(all),
  ];
  return `${parts.filter(Boolean).join('; ')}.`;
}

function sheetBlock(sheet: PlanSheet, label: string, levelNames: string[], at: (p: Pt) => Pt, stairs: ReadStair[], arrivesOnly: ReadonlySet<string>): string {
  const items = sheet.items;
  const walls = items.flatMap((i) => (i.kind === 'wall' ? [i] : []));
  const outline = walls.length ? bbox(walls.flatMap((w) => [at(w.a), at(w.b)])) : null;
  const region = (kind: RegionItem['kind']) => items.filter((i): i is RegionItem => i.kind === kind);
  const k = sheet.scale.metresPerUnit!;
  const rooms = region('room').slice(0, MAX_ROOMS);
  const lines = [
    `Plan ${label} "${sheet.name}" (${levelNames.join(', ')}):`,
    outline ? `  Extent x ${f2(outline.min[0])} to ${f2(outline.max[0])}, y ${f2(outline.min[1])} to ${f2(outline.max[1])} m.` : '',
    walls.length ? `  Walls (x1,y1,x2,y2${walls.some((w) => w.exterior || w.bearing !== 'unknown') ? '; ext = exterior, bearing = load-bearing as drawn, light = carries nothing' : ''}):` : '  No walls drawn.',
    ...walls.slice(0, MAX_WALLS).map((w) => `    ${pts([at(w.a), at(w.b)]).replace(' ', ',')}${w.exterior ? ' ext' : ''}${w.bearing === 'bearing' ? ' bearing' : w.bearing === 'nonBearing' ? ' light' : ''}${w.thicknessM ? ` t${f2(w.thicknessM)}` : ''}`),
    walls.length > MAX_WALLS ? `    … ${walls.length - MAX_WALLS} shorter walls left out.` : '',
    rooms.length ? '  Rooms (name, use, area m², centre):' : '',
    ...rooms.map((r) => `    ${r.name ?? '?'}, ${r.use ?? 'unknown'}, ${f2(area(r.outline) * k * k)}, ${pts([at(centroid(r.outline))])}`),
    ...region('stair').map((r) => {
      const all = stairs.filter((x) => x.regionId === r.id);
      if (all.length) return stairLine(all, r, at);
      return arrivesOnly.has(r.id) ? `  Stair within ${pts(r.outline.map(at))}: it climbs no further than the top storey; the roof closes over it.` : `  Stair within ${pts(r.outline.map(at))}.`;
    }),
    ...region('elevator').map((r) => `  Elevator shaft ${pts(r.outline.map(at))}.`),
    ...region('void').map((r) => `  Void or double height (no slab) ${pts(r.outline.map(at))}.`),
    ...region('step').map((r) => `  Floor step within ${pts(r.outline.map(at))}: the slab there is ${r.dropM !== undefined ? `${f2(Math.abs(r.dropM))} m ${r.dropM >= 0 ? 'below' : 'above'} the floor around it` : 'at another level than the floor around it (height not given: ask)'}.`),
    ...region('noColumn').map((r) => `  No column inside ${pts(r.outline.map(at))}.`),
    ...region('slabEdge').map((r) => `  Slab edge ${pts(r.outline.map(at))}.`),
  ];
  const doors = items.flatMap((i) => (i.kind === 'door' ? [i] : []));
  if (doors.length) lines.push(`  Doors (no column in them): ${doors.map((d) => pts([at(d.a), at(d.b)]).replace(' ', ',')).join('; ')}.`);
  const cols = items.flatMap((i) => (i.kind === 'column' ? [i] : []));
  if (cols.length) lines.push(`  Columns drawn: ${cols.map((c) => `${pts([at(c.at)])}${c.bM && c.hM ? ` ${f2(c.bM)}×${f2(c.hM)}` : ''}${c.label ? ` ${c.label}` : ''}`).join('; ')}.`);
  const grids = items.flatMap((i) => (i.kind === 'grid' ? [i] : []));
  if (grids.length) lines.push(`  Grid lines: ${grids.map((g) => `${g.label ?? ''} ${pts([at(g.a), at(g.b)]).replace(' ', ',')}`.trim()).join('; ')}.`);
  return lines.filter(Boolean).join('\n');
}

export function structurePrompt(r: PlanReading): string {
  const floors = expandLevels(r.levels);
  const plans = r.sheets.filter((s) => s.scale.metresPerUnit && r.levels.some((l) => l.sheetId === s.id));
  const label = new Map(plans.map((s, i) => [s.id, String.fromCharCode(65 + (i % 26))]));
  const top = floors.length ? floors[floors.length - 1]! : null;
  const levelOf = new Map(r.levels.map((l) => [l.id, l]));
  const frames = readingFrames(r);
  const stairs = readStairs(r);
  const topSheet = top?.sheetId ? r.sheets.find((s) => s.id === top.sheetId) : undefined;
  const arrivesOnly = new Set((topSheet?.items ?? []).filter((i) => i.kind === 'stair' && !stairs.some((x) => x.regionId === i.id)).map((i) => i.id));
  const toRoof = stairs.some((x) => x.toRoof);
  const hasStair = r.sheets.some((s) => r.levels.some((l) => l.sheetId === s.id) && s.items.some((i) => i.kind === 'stair'));
  const roofLine = toRoof
    ? `; a stair climbs on to it, so the roof slab leaves that stair's well open and a stair bulkhead covers it: a level ${f2(BULKHEAD_M)} m above the roof, walls or columns around the well from the roof up to it, and a slab over the well`
    : hasStair ? ', closed over every stair well: no stair climbs to it' : '';
  const head = [
    `[Plan reading confirmed by the engineer: what the drawings show, checked and corrected by them; nothing structural is decided yet. Metres, x right, y up; ${plans.length > 1 && plans.some((s) => s.align) ? 'the plans are aligned over each other as the engineer checked them, so a point is the same place on every storey, with the lower left corner of them all at 0,0.' : 'each plan\'s lower left corner at 0,0, so the plans stack.'}`,
    r.brief ? `What they said about the building: ${r.brief}` : '',
    'Storeys, bottom up (floor elevation, floor to floor, plan):',
    ...floors.map((f, i) => {
      const first = floors.findIndex((g) => g.of === f.of);
      const typical = (levelOf.get(f.of)?.repeats ?? 1) > 1;
      const note = !typical ? '' : first === i ? ' (typical floor: write it once)' : ` (same as ${floors[first]!.name})`;
      return `  ${f.name}: ${f2(f.elevationM)}, ${f2(f.heightM)}, plan ${f.sheetId ? label.get(f.sheetId) ?? '?' : '?'}${note}`;
    }),
    top ? `  Roof at ${f2(top.elevationM + top.heightM)}${roofLine}.` : '',
  ];
  const blocks = plans.map((s) => sheetBlock(s, label.get(s.id)!, floors.filter((f) => f.sheetId === s.id).map((f) => f.name), frames.get(s.id) ?? sheetFrame(s)!, stairs.filter((x) => x.sheetId === s.id), arrivesOnly));
  const ask = `Propose the structure for this building with create_building_on_plan, once, in these coordinates: the foundation at the lowest floor, a slab level at every floor above and the roof, the plan of each storey as given. Columns on a logical grid hidden in walls, never inside a room, a door or a no-column zone; beams column to column; slabs in the panels; concrete walls only around a drawn elevator shaft or stair; voids left open.${stairs.length ? ' Each stair given with a walking line goes in stairs as given, its path, width, risers and landing_run unchanged, once for each storey it says it climbs from, up to the level above, and from no other; the landing on the landing given and never over a flight. The slab of the level a stair arrives at leaves its well open, so nobody climbing it meets a slab overhead.' : ' Stair wells left open.'} Say every assumption in the interpretation.]`;
  return [...head, ...blocks, ask].filter(Boolean).join('\n');
}

export function structureRequestShown(r: PlanReading, t: (k: string, p?: Record<string, string | number>) => string): string {
  const floors = expandLevels(r.levels).length;
  const rooms = r.sheets.reduce((n, s) => n + s.items.filter((i) => i.kind === 'room').length, 0);
  return t('planRead.handoff.shown', { floors, rooms });
}

export function templateSegments(sheet: PlanSheet, frame?: (p: Pt) => Pt): number[] {
  const at = frame ?? sheetFrame(sheet);
  if (!at) return [];
  const out: number[] = [];
  for (const i of sheet.items) {
    if (i.kind === 'wall' || i.kind === 'door' || i.kind === 'window') { const a = at(i.a), b = at(i.b); out.push(a[0], a[1], b[0], b[1]); }
    else if ('outline' in i && i.kind !== 'room') {
      const o = i.outline.map(at);
      o.forEach((p, k) => { const q = o[(k + 1) % o.length]!; out.push(p[0], p[1], q[0], q[1]); });
    }
  }
  return out;
}
