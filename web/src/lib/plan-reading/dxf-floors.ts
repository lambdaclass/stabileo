import type { PlanItem, Pt, WallItem } from './types';

export interface Box { min: Pt; max: Pt }
export interface FloorPart { box: Box; title?: string; order?: number }

const JOIN_M = 2;
const MIN_SHARE = 0.3;
const MIN_LENGTH_M = 20;
const MIN_CROSS_SHARE = 0.15;
const ABSORB_M = 6;
const KEEP_M = 3;
const TITLE_REACH_M = 6;

const gap = (a: Box, b: Box) => Math.hypot(Math.max(0, a.min[0] - b.max[0], b.min[0] - a.max[0]), Math.max(0, a.min[1] - b.max[1], b.min[1] - a.max[1]));
const union = (a: Box, b: Box): Box => ({ min: [Math.min(a.min[0], b.min[0]), Math.min(a.min[1], b.min[1])], max: [Math.max(a.max[0], b.max[0]), Math.max(a.max[1], b.max[1])] });
const grow = (b: Box, m: number): Box => ({ min: [b.min[0] - m, b.min[1] - m], max: [b.max[0] + m, b.max[1] + m] });
const inside = (b: Box, p: Pt) => p[0] >= b.min[0] && p[0] <= b.max[0] && p[1] >= b.min[1] && p[1] <= b.max[1];
const segBox = (a: Pt, b: Pt): Box => ({ min: [Math.min(a[0], b[0]), Math.min(a[1], b[1])], max: [Math.max(a[0], b[0]), Math.max(a[1], b[1])] });
const overlaps = (a: Box, b: Box) => a.min[0] <= b.max[0] && b.min[0] <= a.max[0] && a.min[1] <= b.max[1] && b.min[1] <= a.max[1];

/**
 * The floors of a drawing that holds several, side by side: groups of walls far from each other, each
 * long enough to be a plan and walled both ways. Fewer than two such groups and the drawing is one floor.
 * In reading order, top row first and left to right, as plans are laid out on a sheet; metres, y up.
 */
export function floorBoxes(walls: readonly WallItem[]): Box[] {
  const boxes = walls.map((w) => segBox(w.a, w.b));
  const parent = boxes.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (gap(boxes[i]!, boxes[j]!) <= JOIN_M) parent[root(i)] = root(j);
  const groups = new Map<number, { box: Box; len: number; along: number }>();
  walls.forEach((w, i) => {
    const r = root(i), len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const along = Math.abs(w.b[0] - w.a[0]) >= Math.abs(w.b[1] - w.a[1]) ? len : 0;
    const g = groups.get(r);
    groups.set(r, g ? { box: union(g.box, boxes[i]!), len: g.len + len, along: g.along + along } : { box: boxes[i]!, len, along });
  });
  const all = [...groups.values()];
  const biggest = Math.max(0, ...all.map((g) => g.len));
  const isFloor = (g: { len: number; along: number }) => g.len >= Math.max(MIN_LENGTH_M, MIN_SHARE * biggest) && Math.min(g.along, g.len - g.along) >= MIN_CROSS_SHARE * g.len;
  const floors = all.filter(isFloor).map((g) => ({ ...g }));
  if (floors.length < 2) return [];
  for (const g of all.filter((x) => !isFloor(x))) {
    const near = floors.map((f) => gap(f.box, g.box));
    const k = near.indexOf(Math.min(...near));
    if (near[k]! <= ABSORB_M) floors[k]!.box = union(floors[k]!.box, g.box);
  }
  return readingOrder(floors.map((f) => f.box));
}

const CELL_M = 1;
const LONG_SHARE = 0.35;
const MIN_CELL_SHARE = 0.3;
const MIN_SIDE_M = 6;

/**
 * The floors of a drawing whose walls were not recognised, from where its lines gather: cells of a
 * metre the lines pass through, joined across a cell, in groups big enough to be a plan. Lines longer
 * than a third of the drawing, a sheet's frame or a site line, are left out so they join nothing.
 */
export function lineFloorBoxes(lines: readonly number[]): Box[] {
  if (lines.length < 4) return [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i + 1 < lines.length; i += 2) { minX = Math.min(minX, lines[i]!); maxX = Math.max(maxX, lines[i]!); minY = Math.min(minY, lines[i + 1]!); maxY = Math.max(maxY, lines[i + 1]!); }
  const nx = Math.ceil((maxX - minX) / CELL_M) + 1, ny = Math.ceil((maxY - minY) / CELL_M) + 1;
  if (nx * ny > 4e6) return [];
  const long = LONG_SHARE * Math.max(maxX - minX, maxY - minY);
  const cell = new Uint8Array(nx * ny);
  for (let i = 0; i + 3 < lines.length; i += 4) {
    const x1 = lines[i]!, y1 = lines[i + 1]!, x2 = lines[i + 2]!, y2 = lines[i + 3]!;
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len > long) continue;
    const steps = Math.max(1, Math.ceil(len / CELL_M));
    for (let t = 0; t <= steps; t++) {
      const x = x1 + ((x2 - x1) * t) / steps, y = y1 + ((y2 - y1) * t) / steps;
      cell[Math.floor((y - minY) / CELL_M) * nx + Math.floor((x - minX) / CELL_M)] = 1;
    }
  }
  const seen = new Int32Array(nx * ny).fill(-1);
  const groups: Array<{ box: Box; n: number }> = [];
  for (let start = 0; start < cell.length; start++) {
    if (!cell[start] || seen[start]! >= 0) continue;
    const g = groups.length, stack = [start];
    seen[start] = g;
    let n = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    while (stack.length) {
      const c = stack.pop()!, cx = c % nx, cy = (c - cx) / nx;
      n++; x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const qx = cx + dx, qy = cy + dy;
        if (qx < 0 || qy < 0 || qx >= nx || qy >= ny) continue;
        const q = qy * nx + qx;
        if (cell[q] && seen[q]! < 0) { seen[q] = g; stack.push(q); }
      }
    }
    groups.push({ n, box: { min: [minX + x0 * CELL_M, minY + y0 * CELL_M], max: [minX + (x1 + 1) * CELL_M, minY + (y1 + 1) * CELL_M] } });
  }
  const biggest = Math.max(0, ...groups.map((g) => g.n));
  const floors = groups.filter((g) => g.n >= MIN_CELL_SHARE * biggest && Math.min(g.box.max[0] - g.box.min[0], g.box.max[1] - g.box.min[1]) >= MIN_SIDE_M).map((g) => g.box);
  return floors.length < 2 ? [] : readingOrder(floors);
}

function readingOrder(boxes: Box[]): Box[] {
  const sameRow = (a: Box, b: Box) => Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]) > 0.5 * Math.min(a.max[1] - a.min[1], b.max[1] - b.min[1]);
  const rows: Box[][] = [];
  for (const b of [...boxes].sort((p, q) => q.max[1] - p.max[1])) { const row = rows.find((r) => sameRow(r[0]!, b)); if (row) row.push(b); else rows.push([b]); }
  return rows.flatMap((r) => r.sort((a, b) => a.min[0] - b.min[0]));
}

/** Whole words, accents included: `\b` takes "é" for a word boundary, so "étage" would never match. */
const words = (list: string) => new RegExp(`(?<![\\p{L}\\d])(?:${list})(?![\\p{L}\\d])`, 'iu');

const ORDINALS: Array<[RegExp, number]> = [
  [words('primer|primero|first|1st|premier|erste[ns]?|primo|primeiro'), 1],
  [words('segund[oa]|second|2nd|deuxi[eè]me|zweite[ns]?|secondo'), 2],
  [words('tercer|tercero|third|3rd|troisi[eè]me|dritte[ns]?|terzo|terceiro'), 3],
  [words('cuarto|fourth|4th|quatri[eè]me|vierte[ns]?|quarto'), 4],
  [words('quinto|fifth|5th'), 5],
];
const FLOOR_WORD = words('planta|piso|nivel|subsuelo|s[oó]tano|entrepiso|azotea|terraza|floor|level|basement|ground|roof|mezzanine|t[eé]rreo|pavimento|andar|cobertura|[eé]tage|rez|geschoss|erdgeschoss|obergeschoss|keller|dach|pb|piano');
const NOT_PLAN = words('corte|secci[oó]n|fachada|vista|elevaci[oó]n|alzado|section|elevation|fa[cç]ade|view|detalle|detail|schnitt|ansicht|coupe');
const UNDER = words('subsuelo|s[oó]tano|basement|keller');
const ROOF = words('azotea|roof|cobertura|dach|terraza');
const GROUND = words('planta baja|pb|ground|t[eé]rreo|rez|erdgeschoss|parterre|piano terra');
const MEZZANINE = words('entrepiso|mezzanine');
const UPPER = words('planta alta|alta|upper|tipo|typical');
const NUMBER_FIRST = /(\d+)\s*(?:°|º|er|ro|do|to|st|nd|rd|th|\.)?\s*(?:piso|floor|nivel|level|subsuelo|s[oó]tano|basement|andar|pavimento|obergeschoss|[eé]tage|piano)/iu;
const NUMBER_AFTER = /(?:piso|floor|nivel|level|subsuelo|s[oó]tano|basement|andar|piano)\s*(\d+)/iu;

/** The place of a floor's title in the building, bottom up; null for text that names no floor or names a section or elevation. */
export function floorOrder(raw: string): number | null {
  const s = raw.replace(/\\[A-Za-z][^;]*;|[{}]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!FLOOR_WORD.test(s) || NOT_PLAN.test(s)) return null;
  const n = Number(NUMBER_FIRST.exec(s)?.[1] ?? NUMBER_AFTER.exec(s)?.[1] ?? NaN);
  const ordinal = ORDINALS.find(([re]) => re.test(s))?.[1];
  if (UNDER.test(s)) return -(Number.isFinite(n) ? n : ordinal ?? 1);
  if (ROOF.test(s)) return 1000;
  if (GROUND.test(s)) return 0;
  if (MEZZANINE.test(s)) return 0.5;
  if (Number.isFinite(n)) return n;
  if (ordinal !== undefined) return ordinal;
  if (UPPER.test(s)) return 1;
  return null;
}

/** Each floor's title, the floor text nearest above or below its plan, inside the reach. */
export function floorTitles(boxes: readonly Box[], texts: ReadonlyArray<{ at: Pt; value: string }>): FloorPart[] {
  return boxes.map((box) => {
    let best: { title: string; order: number; d: number } | undefined;
    for (const t of texts) {
      if (!inside(grow(box, TITLE_REACH_M), t.at)) continue;
      const order = floorOrder(t.value);
      if (order === null) continue;
      const d = inside(box, t.at) ? TITLE_REACH_M : Math.min(Math.abs(t.at[1] - box.min[1]), Math.abs(t.at[1] - box.max[1]));
      if (!best || d < best.d) best = { title: t.value.replace(/\\[A-Za-z][^;]*;|[{}]/g, ' ').replace(/\s+/g, ' ').trim(), order, d };
    }
    return best ? { box, title: best.title, order: best.order } : { box };
  });
}

function anchor(i: PlanItem): Pt {
  if ('outline' in i) { const o = i.outline; return [o.reduce((s, p) => s + p[0], 0) / o.length, o.reduce((s, p) => s + p[1], 0) / o.length]; }
  if (i.kind === 'column') return i.at;
  return [(i.a[0] + i.b[0]) / 2, (i.a[1] + i.b[1]) / 2];
}

/** Which floor a point belongs to: the one it lies in or nearest to, within the margin; -1 for none. */
export function floorOf(boxes: readonly Box[], p: Pt, margin = KEEP_M): number {
  let best = -1, d = Infinity;
  boxes.forEach((b, k) => { const g = gap(b, { min: p, max: p }); if (g <= margin && g < d) { d = g; best = k; } });
  return best;
}

/** The items of one floor: each by where it sits, a grid line on every floor it crosses. */
export function floorItems(boxes: readonly Box[], items: readonly PlanItem[], k: number): PlanItem[] {
  const box = grow(boxes[k]!, KEEP_M);
  return items.filter((i) => (i.kind === 'grid' ? overlaps(box, segBox(i.a, i.b)) : floorOf(boxes, anchor(i)) === k));
}

/** The drawing's lines (x1,y1,x2,y2 flat) whose middle lies on floor k. */
export function floorLines(boxes: readonly Box[], lines: readonly number[], k: number): number[] {
  const out: number[] = [];
  for (let i = 0; i + 3 < lines.length; i += 4) {
    if (floorOf(boxes, [(lines[i]! + lines[i + 2]!) / 2, (lines[i + 1]! + lines[i + 3]!) / 2]) === k) out.push(lines[i]!, lines[i + 1]!, lines[i + 2]!, lines[i + 3]!);
  }
  return out;
}
