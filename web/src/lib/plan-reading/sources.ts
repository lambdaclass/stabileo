import { parseCadDxf, cadImportProblem, coreBBox } from '../cad/parse';
import { CAD_UNIT_SCALE } from '../cad/types';
import { suggestLayerMappings, extractArchPlan } from '../cad/classify';
import { cadSegments } from '../model/underlay';
import { drawingUnit } from '../pro/ai-building/dxf-template';
import { area, bbox, centroid, dist, mergeCollinearWalls, pointInPolygon, scaleFromDimensions, straightenWalls } from './geometry';
import { roomsFromWalls } from './rooms';
import { gapOpenings, wallsFromFaces, type FaceSeg } from './dxf-walls';
import type { CadDocument } from '../cad/types';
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
  const unnamed = rooms.filter((r) => !r.name);
  if (unnamed.length) flags.push(flag(`planRead.flag.roomsUnnamed|${unnamed.length}`, unnamed.map((r) => r.id)));
  return { ...sheet, items: [...kept, ...rooms], flags };
}

export function sheetFromDxf(text: string, name: string): PlanSheet | { refused: 'unreadable' | 'empty' } {
  const read = readDxf(text, name);
  return 'refused' in read ? read : read.sheet;
}

/** A DXF read by code, with its texts in the drawing's units for a reader that also looks at it. */
export function readDxf(text: string, name: string): { sheet: PlanSheet; texts: Array<{ at: Pt; value: string }> } | { refused: 'unreadable' | 'empty' } {
  let doc;
  try { doc = parseCadDxf(text, name); } catch { return { refused: 'unreadable' }; }
  const problem = cadImportProblem(doc);
  if (problem) return { refused: problem === 'emptyFile' ? 'empty' : 'unreadable' };
  const unit = drawingUnit(doc);
  const mappings = suggestLayerMappings(doc, unit);
  const plan = extractArchPlan(doc, mappings, unit);
  const core = coreBBox(doc), k = CAD_UNIT_SCALE[unit];
  const box = core ? { minX: core.minX * k, minY: core.minY * k, maxX: core.maxX * k, maxY: core.maxY * k } : null;
  const { segments } = cadSegments(doc, unit, undefined, { box });
  const items: PlanItem[] = [];
  const walls = dxfWalls(doc, new Set(mappings.filter((m) => m.role === 'wall').map((m) => m.layer)), k);
  const arcs = doc.entities.flatMap((e) => (e.kind === 'arc' ? [{ c: [e.center.x * k, e.center.y * k] as Pt, r: e.r * k, sweepDeg: ((((e.endAngle - e.startAngle) * 180) / Math.PI) % 360 + 360) % 360 }] : []));
  const openings = gapOpenings(walls, arcs).map((o): OpeningItem => ({ id: newId('o'), kind: o.kind, a: o.a, b: o.b, certainty: o.certainty, source: 'code' }));
  items.push(...walls, ...openings, ...dxfStairs(doc, k));
  for (const c of plan.columns) items.push({ id: newId('c'), kind: 'column', at: [c.at.x, c.at.y], ...(c.b ? { bM: c.b } : {}), ...(c.h ? { hM: c.h } : {}), ...(c.mark ? { label: c.mark } : {}), certainty: 'read', source: 'code' });
  for (const g of plan.gridLines) items.push({ id: newId('g'), kind: 'grid', a: [g.a.x, g.a.y], b: [g.b.x, g.b.y], certainty: 'read', source: 'code' });
  for (const o of plan.openings) items.push({ id: newId('v'), kind: 'void', outline: o.outline.map((p) => [p.x, p.y] as Pt), certainty: 'read', source: 'code' });
  const labels: RoomLabel[] = plan.roomLabels.map((l) => ({ at: [l.at.x, l.at.y], name: l.raw, use: useOfCategory(`${l.raw} ${l.category}`), certainty: 'read', source: 'code' }));
  let sheet: PlanSheet = {
    id: newId('s'), name, role: 'plan',
    source: { kind: 'dxf', fileName: name, lines: segments },
    scale: { metresPerUnit: 1, by: 'dxf' },
    items, flags: [],
  };
  sheet = withRooms(sheet, labels, 1);
  if (!items.some((i) => i.kind === 'wall')) sheet.flags.push(flag('planRead.flag.noWallsDxf'));
  const texts = doc.entities.flatMap((e) => (e.kind === 'text' && e.value.trim() ? [{ at: [e.at.x * k, e.at.y * k] as Pt, value: e.value.trim() }] : []));
  return { sheet, texts };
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
  const regionAt = (kind: RegionItem['kind'], p: Pt) => out.findIndex((i) => i.kind === kind && pointInPolygon(p, (i as RegionItem).outline));
  for (const it of seen.items) {
    if (it.kind === 'room') {
      const outline = it.outline.map(raster.toSheet);
      const k = regionAt('room', centroid(outline));
      if (k < 0) { out.push({ ...it, outline, source: 'ai', certainty: 'inferred' }); continue; }
      const host = out[k] as RegionItem;
      out[k] = { ...host, ...(host.name ? {} : it.name ? { name: it.name } : {}), ...(host.use && host.use !== 'unknown' ? {} : it.use ? { use: it.use } : {}) };
    } else if (it.kind === 'stair' || it.kind === 'elevator' || it.kind === 'void') {
      const outline = it.outline.map(raster.toSheet);
      if (regionAt(it.kind, centroid(outline)) < 0) out.push({ ...it, outline, source: 'ai' });
    } else if (it.kind === 'door' || it.kind === 'window') {
      out.push({ ...it, a: raster.toSheet(it.a), b: raster.toSheet(it.b) });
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
    const k = regionAt('room', p);
    if (k < 0) continue;
    const host = out[k] as RegionItem;
    const name = typeof o!.name === 'string' && o!.name.trim() ? o!.name.trim().slice(0, 60) : undefined;
    const use = roomUse(o!.use);
    out[k] = { ...host, ...(host.name || !name ? {} : { name }), ...(host.use && host.use !== 'unknown' ? {} : use !== 'unknown' ? { use } : {}) };
  }
  const flags = [...sheet.flags.filter((f) => !SCALE_FLAGS.test(f.text)), ...seen.flags.filter((f) => !SCALE_FLAGS.test(f.text) && !f.text.startsWith('planRead.flag.labelOutside'))];
  const unnamed = out.filter((i): i is RegionItem => i.kind === 'room' && !i.name);
  if (unnamed.length) flags.push(flag(`planRead.flag.roomsUnnamed|${unnamed.length}`, unnamed.map((r) => r.id)));
  return { ...sheet, items: out, flags, ...(sheet.levelHint || !seen.levelHint ? {} : { levelHint: seen.levelHint }) };
}

/** A face no other one pairs with, this long or more, is kept as a wall to check in a drawing of double-line walls. */
const LONE_FACE_M = 1.5;
const PAIRED_DRAWING = 0.5;

/**
 * The walls of the wall layers as centrelines. Faces are paired stretch by stretch (`wallsFromFaces`);
 * in a drawing of double-line walls the faces left over are ends, jambs and returns, and only a long
 * one is kept, to check. A drawing of single-line walls keeps every line.
 */
function straightLines(doc: CadDocument, layers: ReadonlySet<string>, k: number): FaceSeg[] {
  const out: FaceSeg[] = [];
  const p = (q: { x: number; y: number }): Pt => [q.x * k, q.y * k];
  for (const e of doc.entities) {
    if (!layers.has(e.layer)) continue;
    if (e.kind === 'line') out.push({ a: p(e.a), b: p(e.b) });
    else if (e.kind === 'polyline') {
      const n = e.closed ? e.pts.length : e.pts.length - 1;
      for (let i = 0; i < n; i++) if (!e.bulges?.[i]) out.push({ a: p(e.pts[i]!), b: p(e.pts[(i + 1) % e.pts.length]!) });
    }
  }
  return out;
}


function dxfWalls(doc: CadDocument, layers: ReadonlySet<string>, k: number): WallItem[] {
  const { walls, leftover, pairedShare } = wallsFromFaces(straightLines(doc, layers, k));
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
    const kind = r.kind === 'stair' || r.kind === 'elevator' || r.kind === 'void' || r.kind === 'noColumn' ? r.kind : null;
    if (kind && outline.length >= 3 && area(outline) > 0) items.push({ id: newId('x'), kind, outline, certainty: certainty(r.certainty), source: 'ai', ...(typeof r.name === 'string' ? { name: r.name } : {}) });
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
  return withRooms({ ...sheet, name: named, role, items, flags, scale, ...(levelHint ? { levelHint } : {}) }, labels, scale.metresPerUnit);
}

export function roomMetrics(sheet: PlanSheet, room: RegionItem): { areaM2: number; widthM: number; depthM: number; centre: Pt } | null {
  const k = sheet.scale.metresPerUnit;
  if (k === null) return null;
  const b = bbox(room.outline);
  return { areaM2: area(room.outline) * k * k, widthM: (b.max[0] - b.min[0]) * k, depthM: (b.max[1] - b.min[1]) * k, centre: centroid(room.outline) };
}
