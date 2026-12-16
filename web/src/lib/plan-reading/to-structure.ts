import { readingFrames } from './align';
import { area, bbox, centroid, expandLevels } from './geometry';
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

function sheetBlock(sheet: PlanSheet, label: string, levelNames: string[], at: (p: Pt) => Pt): string {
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
    ...region('stair').map((r) => `  Stair within ${pts(r.outline.map(at))}.`),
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
    top ? `  Roof at ${f2(top.elevationM + top.heightM)}.` : '',
  ];
  const frames = readingFrames(r);
  const blocks = plans.map((s) => sheetBlock(s, label.get(s.id)!, floors.filter((f) => f.sheetId === s.id).map((f) => f.name), frames.get(s.id) ?? sheetFrame(s)!));
  const ask = 'Propose the structure for this building with create_building_on_plan, once, in these coordinates: the foundation at the lowest floor, a slab level at every floor above and the roof, the plan of each storey as given. Columns on a logical grid hidden in walls, never inside a room, a door or a no-column zone; beams column to column; slabs in the panels; concrete walls only around a drawn elevator shaft or stair; voids and stair wells left open. Say every assumption in the interpretation.]';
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
