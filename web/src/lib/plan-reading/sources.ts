import { parseCadDxf, cadImportProblem, coreBBox } from '../cad/parse';
import { CAD_UNIT_KEY, CAD_UNIT_SCALE } from '../cad/types';
import { suggestLayerMappings, extractArchPlan } from '../cad/classify';
import { cadSegments } from '../model/underlay';
import { drawingUnit } from '../pro/ai-building/dxf-template';
import { area, bbox, centroid, dist, distToSegment, mergeCollinearWalls, pointInPolygon, scaleFromDimensions, straightenWalls } from './geometry';
import { roomsFromWalls } from './rooms';
import { cluesOf, resolveRoomUses, type AiRoomClaim } from './room-uses';
import { gapOpenings, wallsFromFaces, type FaceSeg } from './dxf-walls';
import { floorBoxes, floorItems, floorOf, floorTitles, lineFloorBoxes } from './dxf-floors';
import { unitFromDoors } from './units';
import type { CadDocument, CadEntity } from '../cad/types';
import { flattenCad } from '../cad/flatten';
import { openingInstances, withBlockEvidence } from './dxf-blocks';
import { isFurnishing } from '../cad/block-names';
import { newId } from './ops';
import { ROOM_USES, type Certainty, type PlanFlag, type OpeningItem, type PlanItem, type PlanSheet, type Pt, type RegionItem, type RoomUse, type WallItem } from './types';

export const SCALE_SPREAD_FLAG = 0.05;

export interface RoomLabel { at: Pt; name?: string; use?: RoomUse; certainty: Certainty; source: 'code' | 'ai' }

const flag = (text: string, itemIds: string[] = []): PlanFlag => ({ id: newId('f'), text, itemIds, resolved: false });

/** A drawing's exact scale lets a room close across a window as wide as this in its wall line. */
const DXF_BRIDGE_M = 2.6;

export function withRooms(sheet: PlanSheet, labels: readonly RoomLabel[], metresPerUnit: number | null): PlanSheet {
  const walls = sheet.items.filter((i): i is WallItem => i.kind === 'wall');
  const points = walls.flatMap((w) => [w.a, w.b]);
  if (!points.length) return sheet;
  const ext = bbox(points);
  const size = Math.max(ext.max[0] - ext.min[0], ext.max[1] - ext.min[1]) || 1;
  const k = metresPerUnit;
  const bridge = sheet.source.kind === 'dxf' ? DXF_BRIDGE_M : 1.3;
  const tol = k
    ? { snap: 0.2 / k, gap: bridge / k, minArea: 1 / (k * k) }
    : { snap: size / 150, gap: size / 12, minArea: (size / 40) ** 2 };
  const kept = sheet.items.filter((i) => !(i.kind === 'room' && i.source === 'code'));
  const outlines = roomsFromWalls([...walls, ...sheet.items.filter((i): i is OpeningItem => i.kind === 'window' || i.kind === 'door')], tol);
  const rooms: RegionItem[] = outlines.map((outline) => {
    const inside = labels.filter((l) => pointInPolygon(l.at, outline));
    const label = inside[0];
    return {
      id: newId('r'), kind: 'room', outline, source: 'code',
      certainty: label ? (inside.length > 1 ? 'uncertain' : label.certainty) : 'uncertain',
      ...(label?.name ? { name: label.name } : {}),
      use: label?.use ?? 'unknown',
      ...(inside.length > 1 ? { note: inside.map((l) => l.name ?? '?').join(' / ') } : {}),
    };
  });
  const loose = labels.filter((l) => !outlines.some((o) => pointInPolygon(l.at, o)));
  const flags = [...sheet.flags];
  if (loose.length) flags.push(flag(`planRead.flag.labelOutside|${loose.map((l) => l.name ?? '?').join(', ')}`));
  const unnamed = rooms.filter((r) => !r.name && (!r.use || r.use === 'unknown'));
  if (unnamed.length) flags.push(flag(`planRead.flag.roomsUnnamed|${unnamed.length}`, unnamed.map((r) => r.id)));
  return { ...sheet, items: [...kept, ...rooms], flags };
}

export function sheetFromDxf(text: string, name: string): PlanSheet | { refused: 'unreadable' | 'empty' } {
  const read = readDxf(text, name);
  return 'refused' in read ? read : read.parts[0]!.sheet;
}

export interface DxfPart { sheet: PlanSheet; texts: Array<{ at: Pt; value: string }> }

/**
 * A DXF read into sheets: one, or one per floor when the drawing holds several plans side by side,
 * each with its own items, lines and texts and named by its title when the drawing gives one.
 */
export function readDxf(text: string, name: string): { parts: DxfPart[] } | { refused: 'unreadable' | 'empty' } {
  let doc;
  try { doc = parseCadDxf(text, name); } catch { return { refused: 'unreadable' }; }
  return readCadDoc(doc, name);
}

/** `readDxf` for a drawing already read, from a DXF or a DWG (`readCadFile`). */
export function readCadDoc(source: CadDocument, name: string): { parts: DxfPart[] } | { refused: 'unreadable' | 'empty' } {
  const problem = cadImportProblem(source);
  if (problem) return { refused: problem === 'emptyFile' ? 'empty' : 'unreadable' };
  const unit = drawingUnit(source);
  const mappings = suggestLayerMappings(source, unit);
  const roles = new Map(mappings.map((m) => [m.layer, m.role]));
  // Blocks drawn through, each piece on the layer it shows on; a column symbol stays one column.
  const flat = flattenCad(source, { keep: (_insert, layer) => roles.get(layer) === 'column' });
  const doc: CadDocument = { ...source, entities: flat.entities };
  const plan = extractArchPlan(doc, mappings, unit);
  const k = CAD_UNIT_SCALE[unit];
  const items: PlanItem[] = [];
  const blocks = openingInstances(source, flat, k);
  const walls = dxfWalls(doc, new Set(mappings.filter((m) => m.role === 'wall').map((m) => m.layer)), k, blocks.pieces);
  // A sofa's or a toilet's arc beside a gap is not a door's swing.
  const furnishing = (e: CadEntity) => isFurnishing(e.layer) || (flat.origin.get(e)?.blocks.some(isFurnishing) ?? false);
  const arcs = doc.entities.flatMap((e) => (e.kind === 'arc' && !furnishing(e) ? [{ c: [e.center.x * k, e.center.y * k] as Pt, r: e.r * k, sweepDeg: ((((e.endAngle - e.startAngle) * 180) / Math.PI) % 360 + 360) % 360 }] : []));
  const guessed = unitFromDoors(arcs.filter((c) => c.sweepDeg >= 60 && c.sweepDeg <= 120).map((c) => c.r / k));
  const openings = withBlockEvidence(gapOpenings(walls, arcs), blocks.instances, walls)
    .map((o): OpeningItem => ({ id: newId('o'), kind: o.kind, a: o.a, b: o.b, certainty: o.certainty, source: 'code', ...(o.note ? { note: o.note } : {}) }));
  items.push(...walls, ...openings, ...dxfStairs(doc, k));
  for (const c of plan.columns) items.push({ id: newId('c'), kind: 'column', at: [c.at.x, c.at.y], ...(c.b ? { bM: c.b } : {}), ...(c.h ? { hM: c.h } : {}), ...(c.mark ? { label: c.mark } : {}), certainty: 'read', source: 'code' });
  for (const g of plan.gridLines) items.push({ id: newId('g'), kind: 'grid', a: [g.a.x, g.a.y], b: [g.b.x, g.b.y], certainty: 'read', source: 'code' });
  for (const o of plan.openings) items.push({ id: newId('v'), kind: 'void', outline: o.outline.map((p) => [p.x, p.y] as Pt), certainty: 'read', source: 'code' });
  const labels: RoomLabel[] = plan.roomLabels.map((l) => ({ at: [l.at.x, l.at.y], name: l.raw, use: useOfCategory(`${l.raw} ${l.category}`), certainty: 'read', source: 'code' }));
  const texts = doc.entities.flatMap((e) => (e.kind === 'text' && e.value.trim() ? [{ at: [e.at.x * k, e.at.y * k] as Pt, value: e.value.trim() }] : []));
  const layerNames = doc.layers.map((l) => l.name);
  const segs = (box: { minX: number; minY: number; maxX: number; maxY: number } | null): Lines => {
    const r = cadSegments(doc, unit, undefined, { box, layerOrder: layerNames });
    return { xy: r.segments, layer: r.segLayer ?? [] };
  };
  const make = (sheetName: string, own: PlanItem[], lines: Lines, ownLabels: RoomLabel[], part?: { n: number; title?: string; role: PlanSheet['role'] }): PlanSheet => {
    const hint = part?.title ? { name: part.title } : undefined;
    let sheet: PlanSheet = {
      id: newId('s'), name: sheetName, role: part?.role ?? 'plan',
      source: { kind: 'dxf', fileName: name, ...(doc.origin?.format === 'dwg' ? { format: 'dwg' as const } : {}), lines: lines.xy, lineLayers: lines.layer, layerNames, ...(part ? { part: part.n } : {}) },
      scale: { metresPerUnit: 1, by: 'dxf', unit, ...(guessed && guessed !== unit ? { suggestedUnit: guessed } : {}) },
      items: own, flags: [
        ...(guessed && guessed !== unit ? [flag('planRead.flag.unitSuggest')] : []),
        ...(source.suggestedUnit && source.suggestedUnit !== unit ? [flag(`planRead.flag.unitDeclared|t:${CAD_UNIT_KEY[source.suggestedUnit]}|t:${CAD_UNIT_KEY[unit]}`)] : []),
      ], ...(hint ? { levelHint: hint } : {}),
    };
    sheet = withRooms(sheet, ownLabels, 1);
    sheet = { ...sheet, items: stairsFromRooms(sheet.items) };
    if (!own.some((i) => i.kind === 'wall')) sheet.flags.push(flag('planRead.flag.noWallsDxf'));
    return sheet;
  };
  let boxes = floorBoxes(walls), segments: Lines | null = null;
  if (!boxes.length && walls.length < 4) { segments = segs(null); boxes = lineFloorBoxes(segments.xy); }
  const told = (p: DxfPart): DxfPart => ({ ...p, sheet: resolveRoomUses(p.sheet, p.texts) });
  if (!boxes.length) return { parts: [told({ sheet: make(name, items, segs(drawingBox(doc, walls, k)), labels), texts })] };
  if (!segments) {
    const all = boxes.reduce((a, b) => ({ min: [Math.min(a.min[0], b.min[0]), Math.min(a.min[1], b.min[1])] as Pt, max: [Math.max(a.max[0], b.max[0]), Math.max(a.max[1], b.max[1])] as Pt }));
    segments = segs({ minX: all.min[0] - 3, minY: all.min[1] - 3, maxX: all.max[0] + 3, maxY: all.max[1] + 3 });
  }
  const onFloor = (f: number): Lines => {
    const xy: number[] = [], layer: number[] = [];
    const { xy: l, layer: ly } = segments!;
    for (let i = 0; i + 3 < l.length; i += 4) {
      if (floorOf(boxes, [(l[i]! + l[i + 2]!) / 2, (l[i + 1]! + l[i + 3]!) / 2]) !== f) continue;
      xy.push(l[i]!, l[i + 1]!, l[i + 2]!, l[i + 3]!);
      layer.push(ly[i / 4] ?? 0);
    }
    return { xy, layer };
  };
  const floors = floorTitles(boxes, texts);
  const order = floors.map((_, n) => n);
  if (floors.every((f) => f.order !== undefined)) order.sort((a, b) => floors[a]!.order! - floors[b]!.order! || a - b);
  const titled = floors.filter((f) => f.order !== undefined).length >= 2;
  const taken = new Set<number>();
  const parts = order.map((f, n): DxfPart => {
    const floor = floors[f]!;
    const plan = floor.order !== undefined ? !taken.has(floor.order) : !titled;
    if (floor.order !== undefined) taken.add(floor.order);
    return {
      sheet: make(`${name} · ${floor.title ?? n + 1}`, floorItems(boxes, items, f), onFloor(f), labels.filter((l) => floorOf(boxes, l.at) === f), { n: n + 1, ...(floor.title ? { title: floor.title } : {}), role: plan ? 'plan' : 'other' }),
      texts: texts.filter((t) => floorOf(boxes, t.at, 6) === f),
    };
  });
  parts[0]!.sheet.flags.push(flag(`planRead.flag.floorsSplit|${parts.length}`));
  return { parts: parts.map(told) };
}

/** A drawing's lines, x1,y1,x2,y2 flat, and the layer of each. */
interface Lines { xy: number[]; layer: number[] }

/** Around a building's walls, room for its dimensions, grid bubbles and titles. */
const DRAWING_MARGIN_M = 6;
const DRAWING_MARGIN_SHARE = 0.15;

/**
 * The part of a file the plan is drawn on, in metres: its walls' extent with a margin when walls
 * were read, so no outer wall or façade is cut off by texts or blocks left far away in the file;
 * otherwise the box most of its entities fall in, with the same margin.
 */
function drawingBox(doc: CadDocument, walls: readonly WallItem[], k: number): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let box: { min: Pt; max: Pt } | null = null;
  if (walls.length) box = bbox(walls.flatMap((w) => [w.a, w.b]));
  else {
    const core = coreBBox(doc);
    if (core) box = { min: [core.minX * k, core.minY * k], max: [core.maxX * k, core.maxY * k] };
  }
  if (!box) return null;
  const m = DRAWING_MARGIN_M + DRAWING_MARGIN_SHARE * Math.max(box.max[0] - box.min[0], box.max[1] - box.min[1]);
  return { minX: box.min[0] - m, minY: box.min[1] - m, maxX: box.max[0] + m, maxY: box.max[1] + m };
}

const STAIR_LAYER = /stair|escal|escada|treppe|scala/i;
const STAIR_JOIN_M = 0.5;
const STAIR_MIN_SIDE_M = 0.7;

/** Stairs drawn on a layer of their own: its pieces that touch, gathered into the outline they cover. */
function dxfStairs(doc: CadDocument, k: number): RegionItem[] {
  const boxes: Array<{ min: Pt; max: Pt }> = [];
  for (const e of doc.entities) {
    if (!STAIR_LAYER.test(e.layer)) continue;
    const pts: Pt[] = e.kind === 'line' ? [[e.a.x, e.a.y], [e.b.x, e.b.y]]
      : e.kind === 'polyline' ? e.pts.map((q) => [q.x, q.y] as Pt)
      : e.kind === 'arc' || e.kind === 'circle' ? [[e.center.x - e.r, e.center.y - e.r], [e.center.x + e.r, e.center.y + e.r]]
      : [];
    if (pts.length) boxes.push(bbox(pts.map(([x, y]) => [x * k, y * k] as Pt)));
  }
  const near = (a: { min: Pt; max: Pt }, b: { min: Pt; max: Pt }) =>
    a.min[0] <= b.max[0] + STAIR_JOIN_M && b.min[0] <= a.max[0] + STAIR_JOIN_M && a.min[1] <= b.max[1] + STAIR_JOIN_M && b.min[1] <= a.max[1] + STAIR_JOIN_M;
  const groups: Array<{ min: Pt; max: Pt }> = [];
  for (const b of boxes) {
    let g = { min: [...b.min] as Pt, max: [...b.max] as Pt };
    for (let i = groups.length - 1; i >= 0; i--) {
      if (!near(groups[i]!, g)) continue;
      const o = groups.splice(i, 1)[0]!;
      g = { min: [Math.min(o.min[0], g.min[0]), Math.min(o.min[1], g.min[1])], max: [Math.max(o.max[0], g.max[0]), Math.max(o.max[1], g.max[1])] };
    }
    groups.push(g);
  }
  return groups
    .filter((g) => Math.min(g.max[0] - g.min[0], g.max[1] - g.min[1]) >= STAIR_MIN_SIDE_M)
    .map((g): RegionItem => ({ id: newId('x'), kind: 'stair', outline: [[g.min[0], g.min[1]], [g.max[0], g.min[1]], [g.max[0], g.max[1]], [g.min[0], g.max[1]]], certainty: 'read', source: 'code' }));
}

/** Flags the reading of the picture raises that a drawing to scale already answers. */
const SCALE_FLAGS = /^planRead\.flag\.(noScale|scaleSpread|roomsUnnamed)/;

/**
 * What the AI read on a picture of a DXF, laid over what the code read: the walls stay the code's,
 * exact; the AI names and uses the rooms the code closed, adds the rooms it could not, and the stairs,
 * shafts, voids and openings it sees. Its points, in the picture's pixels, are taken to the drawing's units.
 */
export function aiOverDxf(sheet: PlanSheet, raw: Record<string, unknown>, raster: { width: number; height: number; toSheet: (p: Pt) => Pt }): PlanSheet {
  const seen = applyVisionReading(sheetFromRaster('', raster.width, raster.height, sheet.name, 'image'), raw);
  const out: PlanItem[] = [...sheet.items];
  const claims: AiRoomClaim[] = [];
  const regionAt = (kind: RegionItem['kind'], p: Pt) => out.findIndex((i) => i.kind === kind && pointInPolygon(p, (i as RegionItem).outline));
  const codeRooms = sheet.items.filter((i): i is RegionItem => i.kind === 'room');
  for (const it of seen.items) {
    if (it.kind === 'room') {
      const outline = it.outline.map(raster.toSheet);
      const overlapping = codeRooms.some((r) => pointInPolygon(centroid(outline), r.outline) || outline.some((p) => pointInPolygon(p, r.outline)));
      if (!overlapping) { out.push({ ...it, outline, source: 'ai', certainty: 'inferred' }); continue; }
      if (it.use && it.use !== 'unknown') claims.push({ use: it.use, ...(it.name ? { name: it.name } : {}), outline });
    } else if (it.kind === 'stair' || it.kind === 'elevator' || it.kind === 'void' || it.kind === 'step') {
      const outline = it.outline.map(raster.toSheet);
      if (regionAt(it.kind, centroid(outline)) < 0) out.push({ ...it, outline, source: 'ai' });
    } else if (it.kind === 'door' || it.kind === 'window') {
      const placed = onWall({ ...it, a: raster.toSheet(it.a), b: raster.toSheet(it.b) }, out, sheet.scale.metresPerUnit ?? 1);
      if (placed) out.push(placed);
    } else if (it.kind === 'column' && !sheet.items.some((i) => i.kind === 'column')) {
      out.push({ ...it, at: raster.toSheet(it.at) });
    }
  }
  const rooms = Array.isArray(raw.rooms) ? (raw.rooms as unknown[]) : [];
  for (const r of rooms) {
    const o = r && typeof r === 'object' ? (r as Record<string, unknown>) : null;
    const at = Array.isArray(o?.at) ? (o!.at as unknown[]) : null;
    const x = num(at?.[0]), y = num(at?.[1]);
    if (x === null || y === null) continue;
    const p = raster.toSheet([(x / 1000) * raster.width, (y / 1000) * raster.height]);
    const name = typeof o!.name === 'string' && o!.name.trim() ? o!.name.trim().slice(0, 60) : undefined;
    const use = roomUse(o!.use);
    if (use !== 'unknown') claims.push({ use, ...(name ? { name } : {}), at: p });
  }
  const flags = [...sheet.flags.filter((f) => !SCALE_FLAGS.test(f.text) && !/^planRead\.flag\.(roomsMerged|useVetoed|roomsUnnamed)/.test(f.text)), ...seen.flags.filter((f) => !SCALE_FLAGS.test(f.text) && !f.text.startsWith('planRead.flag.labelOutside'))];
  const before = cluesOf(sheet);
  const pointed = claims.filter((c) => c.at);
  const outlined = claims.filter((c) => !c.at && !pointed.some((q) => c.outline!.length >= 3 && pointInPolygon(q.at!, c.outline!)));
  const told = resolveRoomUses({ ...sheet, items: out }, before.texts, [...pointed, ...outlined]);
  const items = stairsFromRooms(told.items);
  const unnamed = items.filter((i): i is RegionItem => i.kind === 'room' && !i.name && (!i.use || i.use === 'unknown'));
  if (unnamed.length) flags.push(flag(`planRead.flag.roomsUnnamed|${unnamed.length}`, unnamed.map((r) => r.id)));
  flags.push(...told.flags.filter((f) => /^planRead\.flag\.(roomsMerged|useVetoed)/.test(f.text)));
  const role = sheet.source.part !== undefined && sheet.role === 'plan' && seen.role !== 'plan' ? seen.role : sheet.role;
  return { ...sheet, role, items, flags, ...(sheet.levelHint || !seen.levelHint ? {} : { levelHint: seen.levelHint }) };
}

/** An AI opening within this of a wall's line is laid along that wall; one this close to an opening the code read is the same. */
const OPENING_ON_WALL_M = 0.6;
const SAME_OPENING_M = 0.9;

/**
 * An opening the AI read over a drawing, put where the drawing has it: dropped when the code read
 * the same one, laid along the nearest wall otherwise (a model often draws a door from its hinge to
 * the tip of its leaf, across the wall), and left to check when no wall is near.
 */
function onWall<T extends OpeningItem>(o: T, items: readonly PlanItem[], metresPerUnit: number): T | null {
  const mid: Pt = [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2];
  const len = dist(o.a, o.b);
  const near = (m: number) => m / metresPerUnit;
  for (const i of items) {
    if ((i.kind === 'door' || i.kind === 'window') && i.source === 'code' && dist(mid, [(i.a[0] + i.b[0]) / 2, (i.a[1] + i.b[1]) / 2]) <= near(SAME_OPENING_M)) return null;
  }
  let best: WallItem | null = null, d = near(OPENING_ON_WALL_M);
  for (const i of items) if (i.kind === 'wall') { const di = distToSegment(mid, i.a, i.b); if (di <= d) { d = di; best = i; } }
  if (!best) return { ...o, certainty: 'uncertain' };
  const wl = dist(best.a, best.b) || 1;
  const u: Pt = [(best.b[0] - best.a[0]) / wl, (best.b[1] - best.a[1]) / wl];
  const s = (mid[0] - best.a[0]) * u[0] + (mid[1] - best.a[1]) * u[1];
  const c: Pt = [best.a[0] + u[0] * s, best.a[1] + u[1] * s];
  const half = Math.min(len, wl) / 2;
  return { ...o, a: [c[0] - u[0] * half, c[1] - u[1] * half], b: [c[0] + u[0] * half, c[1] + u[1] * half] };
}

/**
 * A room read as a stair is a stair: where a stair outline is already read inside it the room
 * gives way to it, otherwise the room becomes the stair, its outline and name kept.
 */
export function stairsFromRooms(items: readonly PlanItem[]): PlanItem[] {
  const stairs = items.filter((i): i is RegionItem => i.kind === 'stair');
  return items.flatMap((i): PlanItem[] => {
    if (i.kind !== 'room' || i.use !== 'stair') return [i];
    if (stairs.some((s) => pointInPolygon(centroid(s.outline), i.outline))) return [];
    const { use: _, covered: __, ...rest } = i;
    return [{ ...rest, kind: 'stair' }];
  });
}

/** A face no other one pairs with, this long or more, is kept as a wall to check in a drawing of double-line walls. */
const LONE_FACE_M = 1.5;
const PAIRED_DRAWING = 0.5;

/**
 * The walls of the wall layers as centrelines. Faces are paired stretch by stretch (`wallsFromFaces`);
 * in a drawing of double-line walls the faces left over are ends, jambs and returns, and only a long
 * one is kept, to check. A drawing of single-line walls keeps every line.
 */
function straightLines(doc: CadDocument, layers: ReadonlySet<string>, k: number, skip?: ReadonlyMap<CadEntity, unknown>): FaceSeg[] {
  const out: FaceSeg[] = [];
  const p = (q: { x: number; y: number }): Pt => [q.x * k, q.y * k];
  for (const e of doc.entities) {
    if (!layers.has(e.layer) || skip?.has(e)) continue;
    if (e.kind === 'line') out.push({ a: p(e.a), b: p(e.b) });
    else if (e.kind === 'polyline') {
      const n = e.closed ? e.pts.length : e.pts.length - 1;
      for (let i = 0; i < n; i++) if (!e.bulges?.[i]) out.push({ a: p(e.pts[i]!), b: p(e.pts[(i + 1) % e.pts.length]!) });
    }
  }
  return out;
}


/** `skip`: pieces of door and window blocks, which are not walls whatever layer they show on. */
function dxfWalls(doc: CadDocument, layers: ReadonlySet<string>, k: number, skip?: ReadonlyMap<CadEntity, unknown>): WallItem[] {
  const { walls, leftover, pairedShare } = wallsFromFaces(straightLines(doc, layers, k, skip));
  const double = pairedShare >= PAIRED_DRAWING;
  const items: WallItem[] = [
    ...walls.map((w): WallItem => ({ id: newId('w'), kind: 'wall', a: w.a, b: w.b, thicknessM: w.thicknessM, bearing: 'unknown', certainty: 'read', source: 'code' })),
    ...leftover.filter((s) => !double || dist(s.a, s.b) >= LONE_FACE_M).map((s): WallItem => ({ id: newId('w'), kind: 'wall', a: s.a, b: s.b, bearing: 'unknown', certainty: double ? 'uncertain' : 'read', source: 'code' })),
  ];
  return mergeCollinearWalls(items, 0.02);
}

function useOfCategory(category: string): RoomUse {
  const c = category.toLowerCase();
  if (/dorm|bed/.test(c)) return 'bedroom';
  if (/coc|kitch/.test(c)) return 'kitchen';
  if (/ba[ñn]o|bath|toil/.test(c)) return 'bathroom';
  if (/ofic|office/.test(c)) return 'office';
  if (/estar|living|comedor|dining/.test(c)) return 'living';
  if (/escal|stair/.test(c)) return 'stair';
  if (/coch|garag|parking/.test(c)) return 'garage';
  if (/balc/.test(c)) return 'balcony';
  if (/terr/.test(c)) return 'terrace';
  if (/pasil|hall|circ|corr/.test(c)) return 'circulation';
  if (/dep[oó]s|storage/.test(c)) return 'storage';
  if (/local|comerc|retail/.test(c)) return 'commercial';
  return 'other';
}

export function sheetFromRaster(image: string, widthPx: number, heightPx: number, fileName: string, kind: 'image' | 'pdf', page?: number): PlanSheet {
  return {
    id: newId('s'), name: page ? `${fileName} · ${page}` : fileName, role: 'plan',
    source: { kind, fileName, image, widthPx, heightPx, ...(page ? { page } : {}) },
    scale: { metresPerUnit: null, by: null },
    items: [], flags: [],
  };
}


const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const certainty = (v: unknown): Certainty => (v === 'read' || v === 'inferred' || v === 'uncertain' ? v : 'inferred');
const roomUse = (v: unknown): RoomUse => (typeof v === 'string' && (ROOM_USES as readonly string[]).includes(v) ? (v as RoomUse) : 'unknown');

/** Points arrive as [x, y] in thousandths of the image from its top left, y down. */
export function applyVisionReading(sheet: PlanSheet, raw: Record<string, unknown>): PlanSheet {
  const W = sheet.source.widthPx ?? 1000, H = sheet.source.heightPx ?? 1000;
  const pt = (v: unknown): Pt | null => {
    if (!Array.isArray(v) || v.length < 2) return null;
    const x = num(v[0]), y = num(v[1]);
    return x === null || y === null ? null : [(Math.min(Math.max(x, 0), 1000) / 1000) * W, (Math.min(Math.max(y, 0), 1000) / 1000) * H];
  };
  const seg = (o: Record<string, unknown>): [Pt, Pt] | null => { const a = pt(o.a), b = pt(o.b); return a && b && dist(a, b) > 0 ? [a, b] : null; };
  const list = (k: string) => (Array.isArray(raw[k]) ? (raw[k] as unknown[]).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : []);
  const flags: PlanFlag[] = [];
  const items: PlanItem[] = [];

  const size = Math.max(W, H);
  let walls: WallItem[] = [];
  for (const w of list('walls')) {
    const s = seg(w);
    if (!s) continue;
    walls.push({ id: newId('w'), kind: 'wall', a: s[0], b: s[1], bearing: w.bearing === 'bearing' ? 'bearing' : 'unknown', ...(w.exterior === true ? { exterior: true } : {}), certainty: certainty(w.certainty), source: 'ai' });
  }
  walls = mergeCollinearWalls(straightenWalls(walls), size / 300);
  items.push(...walls);
  for (const o of list('openings')) {
    const s = seg(o);
    if (s) items.push({ id: newId('o'), kind: o.kind === 'window' ? 'window' : 'door', a: s[0], b: s[1], certainty: certainty(o.certainty), source: 'ai' });
  }
  for (const r of list('regions')) {
    const outline = Array.isArray(r.outline) ? (r.outline as unknown[]).map(pt).filter((p): p is Pt => !!p) : [];
    const kind = r.kind === 'stair' || r.kind === 'elevator' || r.kind === 'void' || r.kind === 'noColumn' || r.kind === 'step' ? r.kind : null;
    const drop = kind === 'step' ? num(r.drop_m) : null;
    if (kind && outline.length >= 3 && area(outline) > 0) items.push({ id: newId('x'), kind, outline, certainty: certainty(r.certainty), source: 'ai', ...(typeof r.name === 'string' ? { name: r.name } : {}), ...(drop !== null && Math.abs(drop) <= 10 ? { dropM: drop } : {}) });
  }
  for (const c of list('columns')) {
    const at = pt(c.at);
    if (at) items.push({ id: newId('c'), kind: 'column', at, certainty: certainty(c.certainty), source: 'ai', ...(typeof c.label === 'string' ? { label: c.label } : {}) });
  }
  for (const d of list('dimensions')) {
    const s = seg(d), v = num(d.value_m);
    if (s && v && v > 0) items.push({ id: newId('d'), kind: 'dimension', a: s[0], b: s[1], valueM: v, ...(typeof d.text === 'string' ? { text: d.text } : {}), certainty: 'read', source: 'ai' });
  }
  for (const g of list('grids')) {
    const s = seg(g);
    if (s) items.push({ id: newId('g'), kind: 'grid', a: s[0], b: s[1], certainty: certainty(g.certainty), source: 'ai', ...(typeof g.label === 'string' ? { label: g.label } : {}) });
  }

  const dims = items.filter((i) => i.kind === 'dimension');
  const fromDims = scaleFromDimensions(dims);
  const scale = fromDims
    ? { metresPerUnit: fromDims.metresPerUnit, by: 'dimensions' as const, spread: fromDims.spread }
    : { metresPerUnit: null, by: null };
  if (!fromDims) flags.push(flag('planRead.flag.noScale'));
  else if (fromDims.spread > SCALE_SPREAD_FLAG) flags.push(flag(`planRead.flag.scaleSpread|${Math.round(fromDims.spread * 100)}`, dims.map((d) => d.id)));
  for (const u of Array.isArray(raw.uncertainties) ? (raw.uncertainties as unknown[]) : []) {
    if (typeof u === 'string' && u.trim()) flags.push(flag(u.trim().slice(0, 300)));
  }
  const role = raw.sheet_role === 'section' || raw.sheet_role === 'elevation' || raw.sheet_role === 'site' || raw.sheet_role === 'structure' || raw.sheet_role === 'other' ? raw.sheet_role : 'plan';
  const labels: RoomLabel[] = list('rooms').flatMap((r) => {
    const at = pt(r.at);
    return at ? [{ at, ...(typeof r.name === 'string' ? { name: r.name.slice(0, 60) } : {}), use: roomUse(r.use), certainty: certainty(r.certainty), source: 'ai' as const }] : [];
  });
  const named = typeof raw.sheet_name === 'string' && raw.sheet_name.trim() ? raw.sheet_name.trim().slice(0, 80) : sheet.name;
  const lv = raw.level && typeof raw.level === 'object' ? (raw.level as Record<string, unknown>) : null;
  const levelHint = lv ? {
    ...(typeof lv.name === 'string' ? { name: lv.name.slice(0, 60) } : {}),
    ...(num(lv.repeats) && num(lv.repeats)! >= 1 ? { repeats: Math.min(200, Math.floor(num(lv.repeats)!)) } : {}),
    ...(num(lv.elevation_m) !== null ? { elevationM: num(lv.elevation_m)! } : {}),
    ...(num(lv.height_m) && num(lv.height_m)! > 1 ? { heightM: num(lv.height_m)! } : {}),
  } : undefined;
  // A room's name as the AI read it written on the drawing is the drawing's label, weighed as one: the AI's own use never displaces it.
  const written = labels.filter((l) => l.name).map((l) => ({ at: l.at, value: l.name! }));
  const read = resolveRoomUses(withRooms({ ...sheet, name: named, role, items, flags, scale, ...(levelHint ? { levelHint } : {}) }, labels, scale.metresPerUnit), written, labels.filter((l) => l.use && l.use !== 'unknown').map((l) => ({ use: l.use!, ...(l.name ? { name: l.name } : {}), at: l.at })));
  return { ...read, items: stairsFromRooms(read.items) };
}

export function roomMetrics(sheet: PlanSheet, room: RegionItem): { areaM2: number; widthM: number; depthM: number; centre: Pt } | null {
  const k = sheet.scale.metresPerUnit;
  if (k === null) return null;
  const b = bbox(room.outline);
  return { areaM2: area(room.outline) * k * k, widthM: (b.max[0] - b.min[0]) * k, depthM: (b.max[1] - b.min[1]) * k, centre: centroid(room.outline) };
}
