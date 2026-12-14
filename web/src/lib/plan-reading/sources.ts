/**
 * A plan reading's sheets from what was attached. A DXF is read by code alone: its walls, columns,
 * grids and room labels, in metres. An image or a PDF page is read once by the AI (`read_plan`),
 * whose answer is cleaned here: walls straightened and joined, rooms found from the walls, the scale
 * taken from the drawing's own dimensions, and what does not add up flagged.
 */
import { parseCadDxf, cadImportProblem, coreBBox } from '../cad/parse';
import { suggestLayerMappings, extractArchPlan } from '../cad/classify';
import { cadSegments } from '../model/underlay';
import { drawingUnit } from '../pro/ai-building/dxf-template';
import { area, bbox, centroid, dist, mergeCollinearWalls, pointInPolygon, scaleFromDimensions, straightenWalls } from './geometry';
import { roomsFromWalls } from './rooms';
import { newId } from './ops';
import { ROOM_USES, type Certainty, type PlanFlag, type PlanItem, type PlanSheet, type Pt, type RegionItem, type RoomUse, type WallItem } from './types';

/** A drawing's dimensions disagreeing by more than this under one scale are flagged. */
export const SCALE_SPREAD_FLAG = 0.05;

export interface RoomLabel { at: Pt; name?: string; use?: RoomUse; certainty: Certainty; source: 'code' | 'ai' }

const flag = (text: string, itemIds: string[] = []): PlanFlag => ({ id: newId('f'), text, itemIds, resolved: false });

/** Rooms from the sheet's walls, each named by the label inside it; labels outside every room are kept as flags. */
export function withRooms(sheet: PlanSheet, labels: readonly RoomLabel[], metresPerUnit: number | null): PlanSheet {
  const walls = sheet.items.filter((i): i is WallItem => i.kind === 'wall');
  const points = walls.flatMap((w) => [w.a, w.b]);
  if (!points.length) return sheet;
  const ext = bbox(points);
  const size = Math.max(ext.max[0] - ext.min[0], ext.max[1] - ext.min[1]) || 1;
  const k = metresPerUnit;
  const tol = k
    ? { snap: 0.2 / k, gap: 1.3 / k, minArea: 1 / (k * k) }
    : { snap: size / 150, gap: size / 12, minArea: (size / 40) ** 2 };
  const kept = sheet.items.filter((i) => !(i.kind === 'room' && i.source === 'code'));
  const outlines = roomsFromWalls(walls, tol);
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

/** A DXF as a sheet in metres: line work for the background, and what its layers say. */
export function sheetFromDxf(text: string, name: string): PlanSheet | { refused: 'unreadable' | 'empty' } {
  let doc;
  try { doc = parseCadDxf(text, name); } catch { return { refused: 'unreadable' }; }
  const problem = cadImportProblem(doc);
  if (problem) return { refused: problem === 'emptyFile' ? 'empty' : 'unreadable' };
  const unit = drawingUnit(doc);
  const plan = extractArchPlan(doc, suggestLayerMappings(doc, unit), unit);
  const { segments } = cadSegments(doc, unit, undefined, { box: coreBBox(doc) });
  const items: PlanItem[] = [];
  for (const w of plan.walls) items.push({ id: newId('w'), kind: 'wall', a: [w.a.x, w.a.y], b: [w.b.x, w.b.y], ...(w.thickness ? { thicknessM: w.thickness } : {}), bearing: 'unknown', certainty: 'read', source: 'code' });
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
  if (!plan.walls.length) sheet.flags.push(flag('planRead.flag.noWallsDxf'));
  return sheet;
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

/** An image or a PDF page as an empty sheet in pixels, y down, waiting for its reading. */
export function sheetFromRaster(image: string, widthPx: number, heightPx: number, fileName: string, kind: 'image' | 'pdf', page?: number): PlanSheet {
  return {
    id: newId('s'), name: page ? `${fileName} · ${page}` : fileName, role: 'plan',
    source: { kind, fileName, image, widthPx, heightPx, ...(page ? { page } : {}) },
    scale: { metresPerUnit: null, by: null },
    items: [], flags: [],
  };
}

// ─── The AI's reading of a raster sheet ───────────────────────────────

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const certainty = (v: unknown): Certainty => (v === 'read' || v === 'inferred' || v === 'uncertain' ? v : 'inferred');
const roomUse = (v: unknown): RoomUse => (typeof v === 'string' && (ROOM_USES as readonly string[]).includes(v) ? (v as RoomUse) : 'unknown');

/**
 * The `read_plan` answer onto a raster sheet. Points come as [x, y] in thousandths of the image's
 * width and height from its top left, which a vision model places better than pixels.
 */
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

/** A room's area and size in metres, or null without a scale. */
export function roomMetrics(sheet: PlanSheet, room: RegionItem): { areaM2: number; widthM: number; depthM: number; centre: Pt } | null {
  const k = sheet.scale.metresPerUnit;
  if (k === null) return null;
  const b = bbox(room.outline);
  return { areaM2: area(room.outline) * k * k, widthM: (b.max[0] - b.min[0]) * k, depthM: (b.max[1] - b.min[1]) * k, centre: centroid(room.outline) };
}
