import { readingFrames } from './align';
import { area, bbox, centroid, expandLevels } from './geometry';
import { BULKHEAD_M } from './bulkhead';
import { stairKey, studyStairs, type ReadStair, type StairGap, type TopStair } from './stair-study';
import type { PlanReading, PlanSheet, Pt, RegionItem } from './types';

export { readStairs, type ReadStair } from './stair-study';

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

/** The storeys a stair climbs from, by name: all of them while few, else the first and the last. */
function climbsFrom(all: readonly ReadStair[]): string {
  const names = all.map((x) => x.storey);
  const list = names.length <= 6 ? names.join(', ') : `${names[0]} to ${names[names.length - 1]} (${names.length} storeys)`;
  const roof = all.some((x) => x.toRoof) ? `, the last flight from ${names[names.length - 1]} on to the roof` : ', none from the top storey';
  return `climbs from ${list} to the level above${names.length > 1 ? ' each' : ''}${roof}`;
}

const rect = (r: readonly Pt[]) => r.length === 4 && r.every((p, i) => { const q = r[(i + 1) % 4]!; return Math.abs(p[0] - q[0]) < 1e-6 || Math.abs(p[1] - q[1]) < 1e-6; });

function wellText(s: ReadStair): string {
  if (s.wellShape.length === 1 && rect(s.wellShape[0]!)) return `well left open ${pts([s.well.min, s.well.max])}`;
  return `well left open within ${s.wellShape.map((r) => pts(r)).join(' and ')}`;
}

const GAP: Record<StairGap['why'], string> = {
  noStair: 'whose plan shows no stair where it lands',
  noPlan: 'which has no plan',
  notAligned: 'whose plan is not placed over this one with certainty',
};

function stairLine(all: readonly ReadStair[], region: RegionItem, at: (p: Pt) => Pt, gaps: readonly StairGap[]): string {
  const s = all[0]!;
  const how = s.by === 'drawing' ? `a ${s.shape === 'straight' ? 'straight flight' : `${s.shape} stair`} read from the steps drawn` : `a ${s.shape === 'straight' ? 'straight flight' : `${s.shape} stair`} guessed from its outline (no steps drawn)`;
  const parts = [
    `  Stair within ${pts(region.outline.map(at))}, ${how}: walking line ${pts(s.path)}, width ${f2(s.width)}`,
    s.risers ? `risers ${s.risers.map((n) => String(n ?? 0)).join(', ')} (${s.rise.risers} of ${f2(s.rise.riser)} m for ${f2(s.rise.heightM)} m)` : '',
    s.landingRun !== null ? `landing_run ${f2(s.landingRun)}` : '',
    ...s.landings.map((l) => `landing ${pts(l)}`),
    wellText(s),
    climbsFrom(all),
    ...gaps.map((g) => `the flight from ${g.storey} lands on ${g.above}, ${GAP[g.why]}`),
  ];
  return `${parts.filter(Boolean).join('; ')}.`;
}

const HELD: Record<'declined' | 'arrives' | 'doubt', string> = {
  declined: 'the engineer says it climbs no further than the top storey; the roof closes over it.',
  arrives: 'it is the flight arriving from the storey below and climbs no further; the roof closes over it.',
  doubt: 'the plans do not settle whether it climbs on to the roof, so no flight climbs from the top storey and the roof closes over it.',
};

function sheetBlock(sheet: PlanSheet, label: string, levelNames: string[], at: (p: Pt) => Pt, stairs: ReadStair[], held: ReadonlyMap<string, TopStair>, gaps: readonly StairGap[]): string {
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
      const key = stairKey(sheet.id, r.id);
      const all = stairs.filter((x) => x.key === key);
      if (all.length) return stairLine(all, r, at, gaps.filter((g) => g.key === key));
      const h = held.get(key);
      return h && h.roof !== 'asked' && h.roof !== 'inferred' ? `  Stair within ${pts(r.outline.map(at))}: ${HELD[h.roof]}` : `  Stair within ${pts(r.outline.map(at))}.`;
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
  const study = studyStairs(r);
  const stairs = study.flights;
  const held = new Map(study.top.map((t) => [t.key, t]));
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
  const blocks = plans.map((s) => sheetBlock(s, label.get(s.id)!, floors.filter((f) => f.sheetId === s.id).map((f) => f.name), frames.get(s.id) ?? sheetFrame(s)!, stairs.filter((x) => x.sheetId === s.id), held, study.gaps));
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
