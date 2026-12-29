/**
 * A room's use told from every clue there is, weighed by the rules of `data/room-rules.json`: the
 * labels drawn in it, the AI's reading of the picture, its area, its shape and doors, and what is
 * drawn inside it. The drawing's own label prevails; the AI weighs in but cannot override it, and
 * a use its area rules out is dropped and flagged. What the engineer set is never touched.
 */
import polygonClipping, { type Ring } from 'polygon-clipping';
import { area, bbox, pointInPolygon } from './geometry';
import { ROOM_RULES, roomRule, ruleApplies, type SheetKind } from './room-rules';
import { type OpeningItem, type PlanFlag, type PlanSheet, type Pt, type RegionItem, type RoomUse } from './types';

export interface RoomFeatures {
  areaM2: number | null;
  widthM: number | null;
  lengthM: number | null;
  doors: number;
  windows: number;
  /** Lines drawn inside on a furniture or fixtures layer, per m²; null where the sheet has no layers. */
  furnitureLinesPerM2: number | null;
  labels: Array<{ use: RoomUse; text: string }>;
}

export interface UseClaim { use: RoomUse; weight: number; rule: string }
export interface AiRoomClaim { use: RoomUse; name?: string; at?: Pt; outline?: Pt[] }

export interface UseDecision {
  use: RoomUse;
  certainty: RegionItem['certainty'];
  name?: string;
  /** The rules that carried the decision. */
  by: string[];
  /** A use the AI claimed that the area rules out. */
  vetoed?: RoomUse;
  /** A label of the drawing the area or another use contradicts: kept, and shown for review. */
  conflict?: { use: RoomUse; with: 'area' | RoomUse };
}

let fold: Map<string, RoomUse> | null = null;
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** A label's text without MTEXT's formatting codes. */
export function cleanLabel(raw: string): string {
  return raw.replace(/\\P/g, ' ').replace(/\\p[^;]*;/g, '').replace(/\{\\[^;{}]*;/g, '').replace(/\\[A-Za-z][^;\\{}]*;/g, '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
}

/** The use a label names, by the longest word of the vocabulary it holds; null when it names none. */
export function labelUse(raw: string): RoomUse | null {
  const rule = roomRule('room.label.words');
  const text = plain(cleanLabel(raw));
  if (!text || text.length > rule.params.maxLength!) return null;
  if (!fold) {
    fold = new Map();
    for (const [use, words] of Object.entries(rule.words ?? {})) for (const w of words!) fold.set(plain(w), use as RoomUse);
  }
  let best: { use: RoomUse; len: number } | null = null;
  for (const [w, use] of fold) {
    if (w.length <= (best?.len ?? 0)) continue;
    const at = text.indexOf(w);
    if (at < 0) continue;
    const latin = /^[a-z .']+$/.test(w);
    if (latin) {
      const before = text[at - 1] ?? '', after = text[at + w.length] ?? '';
      if (/[a-z0-9]/.test(before) || /[a-z0-9]/.test(after)) continue;
    }
    best = { use, len: w.length };
  }
  return best?.use ?? null;
}

const near = (p: Pt, ring: readonly Pt[], tol: number) => ring.some((a, i) => {
  const b = ring[(i + 1) % ring.length]!, dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]) <= tol;
});

/** What can be read off a room of a sheet: its size and shape in metres, its doors and windows, what is drawn in it and the labels in it. */
export function roomFeatures(sheet: PlanSheet, room: RegionItem, texts: ReadonlyArray<{ at: Pt; value: string }> = []): RoomFeatures {
  const k = sheet.scale.metresPerUnit;
  const o = room.outline;
  let widthM: number | null = null, lengthM: number | null = null;
  if (k) {
    let u: Pt = [1, 0], best = 0;
    o.forEach((p, i) => { const q = o[(i + 1) % o.length]!, L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L]; } });
    const along = o.map((p) => p[0] * u[0] + p[1] * u[1]), across = o.map((p) => -p[0] * u[1] + p[1] * u[0]);
    const a = (Math.max(...along) - Math.min(...along)) * k, c = (Math.max(...across) - Math.min(...across)) * k;
    widthM = Math.min(a, c); lengthM = Math.max(a, c);
  }
  const areaM2 = k ? area(o) * k * k : null;
  const tol = k ? 0.25 / k : 0;
  const openings = sheet.items.filter((i): i is OpeningItem => (i.kind === 'door' || i.kind === 'window') && !!k && near([(i.a[0] + i.b[0]) / 2, (i.a[1] + i.b[1]) / 2], o, tol));
  let furnitureLinesPerM2: number | null = null;
  const { lines, lineLayers, layerNames } = sheet.source;
  const wet = roomRule('room.furniture.wet');
  if (sheet.source.kind === 'dxf' && lines && lineLayers && layerNames && areaM2) {
    const pattern = new RegExp((wet.layers ?? []).join('|'), 'i');
    const furniture = new Set(layerNames.map((n, i) => (pattern.test(n) ? i : -1)).filter((i) => i >= 0));
    const b = bbox(o);
    let n = 0;
    for (let i = 0; i + 3 < lines.length; i += 4) {
      if (!furniture.has(lineLayers[i / 4]!)) continue;
      const m: Pt = [(lines[i]! + lines[i + 2]!) / 2, (lines[i + 1]! + lines[i + 3]!) / 2];
      if (m[0] < b.min[0] || m[0] > b.max[0] || m[1] < b.min[1] || m[1] > b.max[1]) continue;
      if (pointInPolygon(m, o)) n++;
    }
    furnitureLinesPerM2 = n / areaM2;
  }
  const labels = texts.flatMap((t) => { if (!pointInPolygon(t.at, o)) return []; const use = labelUse(t.value); return use ? [{ use, text: cleanLabel(t.value) }] : []; });
  return { areaM2, widthM, lengthM, doors: openings.filter((i) => i.kind === 'door').length, windows: openings.filter((i) => i.kind === 'window').length, furnitureLinesPerM2, labels };
}

/** Every clue the rules draw from a room's features and the AI's claims, each with its weight and rule. */
export function useClaims(f: RoomFeatures, kind: SheetKind, ai: readonly RoomUse[] = []): UseClaim[] {
  const out: UseClaim[] = [];
  const on = (id: string) => { const r = roomRule(id); return ruleApplies(r, kind) ? r : null; };
  const label = on('room.label.words');
  if (label) for (const l of f.labels) out.push({ use: l.use, weight: label.params.weight!, rule: label.id });
  // The AI is one source: however many times it names a use for a room, that use counts once.
  const vision = on('room.ai.vision');
  if (vision) for (const use of new Set(ai)) out.push({ use, weight: vision.params.weight!, rule: vision.id });
  const hall = on('room.shape.hall');
  if (hall && f.areaM2 !== null) {
    const p = hall.params, empty = f.furnitureLinesPerM2 === null || f.furnitureLinesPerM2 <= p.emptyMaxLinesPerM2!;
    const hub = f.areaM2 <= p.hubMaxAreaM2! && f.doors >= p.hubMinDoors! && empty;
    const small = f.areaM2 <= p.smallMaxAreaM2! && f.doors >= p.smallMinDoors! && empty;
    const corridor = f.widthM !== null && f.lengthM !== null && f.widthM <= p.corridorMaxWidthM! && f.lengthM / f.widthM >= p.corridorMinAspect! && empty;
    if (hub || small || corridor) out.push({ use: 'circulation', weight: p.weight!, rule: hall.id });
  }
  const wet = on('room.furniture.wet');
  if (wet && f.areaM2 !== null && f.furnitureLinesPerM2 !== null && f.furnitureLinesPerM2 >= wet.params.minLinesPerM2! && f.areaM2 <= wet.params.maxAreaM2!) {
    const kitchen = f.areaM2 >= wet.params.kitchenFromAreaM2!;
    out.push({ use: kitchen ? 'kitchen' : 'bathroom', weight: wet.params.weight!, rule: wet.id });
    out.push({ use: kitchen ? 'bathroom' : 'kitchen', weight: wet.params.weight! / 2, rule: wet.id });
  }
  const bed = on('room.furniture.bed');
  if (bed && f.areaM2 !== null && f.furnitureLinesPerM2 !== null) {
    const p = bed.params;
    if (f.furnitureLinesPerM2 >= p.minLinesPerM2! && f.furnitureLinesPerM2 <= p.maxLinesPerM2! && f.areaM2 >= p.minAreaM2! && f.areaM2 <= p.maxAreaM2! && f.doors <= p.maxDoors!) out.push({ use: 'bedroom', weight: p.weight!, rule: bed.id });
  }
  const living = on('room.size.living');
  if (living && f.areaM2 !== null && f.areaM2 >= living.params.minAreaM2! && f.doors >= living.params.minDoors!) out.push({ use: 'living', weight: living.params.weight!, rule: living.id });
  const sized = on('room.area.range');
  if (sized && f.areaM2 !== null) {
    const uses = new Set(out.map((c) => c.use));
    for (const use of uses) {
      const r = sized.ranges?.[use];
      if (!r) continue;
      if (f.areaM2 < r.possible[0] || f.areaM2 > r.possible[1]) out.push({ use, weight: sized.params.vetoWeight!, rule: sized.id });
      else if (f.areaM2 >= r.likely[0] && f.areaM2 <= r.likely[1]) out.push({ use, weight: sized.params.likelyWeight!, rule: sized.id });
    }
  }
  return out;
}

/** The use the claims add up to, how sure it is, and an AI claim the area ruled out. */
export function decideUse(claims: readonly UseClaim[], labels: RoomFeatures['labels'] = [], ai: readonly AiRoomClaim[] = []): UseDecision {
  const score = new Map<RoomUse, number>();
  for (const c of claims) score.set(c.use, (score.get(c.use) ?? 0) + c.weight);
  const ranked = [...score].sort((a, b) => b[1] - a[1]);
  const [top, second] = ranked;
  const res = ROOM_RULES.resolution;
  const veto = roomRule('room.area.range').params.vetoWeight!;
  const vetoed = ai.map((a) => a.use).find((u) => claims.some((c) => c.use === u && c.rule === 'room.area.range' && c.weight === veto));
  // A label of the drawing is never displaced: by the AI, by the furniture or by the area. Where the
  // area rules it out or another use outscores it, it is kept, uncertain, and the conflict is shown.
  const drawn = labels.length ? [...labels].sort((a, b) => (score.get(b.use) ?? 0) - (score.get(a.use) ?? 0))[0]! : null;
  if (drawn) {
    const areaVeto = claims.some((c) => c.use === drawn.use && c.rule === 'room.area.range' && c.weight === veto);
    const rival = ranked.find(([u]) => u !== drawn.use);
    const own = score.get(drawn.use) ?? 0;
    const outscored = !!rival && rival[1] >= own;
    const margin = own - (rival?.[1] ?? 0);
    const certainty = !areaVeto && !outscored && margin >= res.readMargin! ? 'read' : 'uncertain';
    const by = [...new Set(claims.filter((c) => c.use === drawn.use && c.weight > 0).map((c) => c.rule))];
    const conflict = areaVeto ? { use: drawn.use, with: 'area' as const } : outscored ? { use: drawn.use, with: rival![0] } : undefined;
    return { use: drawn.use, certainty, name: drawn.text, by, ...(vetoed ? { vetoed } : {}), ...(conflict ? { conflict } : {}) };
  }
  if (!top || top[1] <= 0) return { use: 'unknown', certainty: 'uncertain', by: [], ...(vetoed ? { vetoed } : {}) };
  const margin = top[1] - (second?.[1] ?? 0);
  const certainty = top[1] >= res.inferredScore! && margin >= res.inferredMargin! ? 'inferred' : 'uncertain';
  const name = ai.find((a) => a.use === top[0] && a.name)?.name;
  const by = [...new Set(claims.filter((c) => c.use === top[0] && c.weight > 0).map((c) => c.rule))];
  return { use: top[0], certainty, ...(name ? { name } : {}), by, ...(vetoed ? { vetoed } : {}) };
}

const ring = (o: readonly Pt[]): Ring => o.map((p) => [p[0], p[1]] as [number, number]);

/** Which room of `rooms` an AI claim speaks for: the one that holds its point, else the one its outline overlaps most. */
function claimedRoom(rooms: readonly RegionItem[], c: AiRoomClaim): number {
  if (c.at) { const i = rooms.findIndex((r) => pointInPolygon(c.at!, r.outline)); if (i >= 0) return i; }
  if (!c.outline || c.outline.length < 3) return -1;
  let best = -1, most = 0;
  rooms.forEach((r, i) => {
    const shared = polygonClipping.intersection([ring(r.outline)], [ring(c.outline!)]).reduce((s, poly) => s + area(poly[0]!.map((p) => [p[0], p[1]] as Pt)), 0);
    if (shared > most) { most = shared; best = i; }
  });
  return most > 0.3 * area(c.outline) ? best : -1;
}

/** Uses an open room shares (a living and dining room, a hall by the stair); two labels of any other mean two rooms. */
const SHARED_USES: ReadonlySet<RoomUse> = new Set(['living', 'kitchen', 'circulation', 'stair']);

/** Whether a room's labels name rooms of their own that its walls did not part: two bedrooms, a bedroom and a bathroom. */
export function partsLabelled(labels: RoomFeatures['labels']): boolean {
  const own = labels.filter((l) => !SHARED_USES.has(l.use));
  return own.length >= 2;
}

/**
 * The clues the rooms of a sheet were already told by, to weigh again when the rooms are found anew
 * or the AI adds its reading: a label's text at the room's centre, an AI's use as its claim.
 */
export function cluesOf(sheet: PlanSheet): { texts: Array<{ at: Pt; value: string }>; ai: AiRoomClaim[] } {
  const texts: Array<{ at: Pt; value: string }> = [], ai: AiRoomClaim[] = [];
  for (const r of sheet.items) {
    if (r.kind !== 'room' || r.source === 'user' || !r.useBy?.length) continue;
    const o = r.outline, at: Pt = [o.reduce((t, p) => t + p[0], 0) / o.length, o.reduce((t, p) => t + p[1], 0) / o.length];
    const inside: Pt = pointInPolygon(at, o) ? at : o[0]!;
    if (r.useBy.includes('room.label.words') && r.name) texts.push({ at: inside, value: r.name });
    if (r.useBy.includes('room.ai.vision') && r.use && r.use !== 'unknown') ai.push({ use: r.use, ...(r.name ? { name: r.name } : {}), at: inside });
  }
  return { texts, ai };
}

let flagSeq = 0;
const flag = (text: string, itemIds: string[]): PlanFlag => ({ id: `fu${Date.now().toString(36)}${(flagSeq++).toString(36)}`, text, itemIds, resolved: false });

/**
 * Every room of the sheet the engineer has not set, given the use its clues add up to; rooms with
 * two labels of their own, and AI uses their area rules out, flagged.
 */
export function resolveRoomUses(sheet: PlanSheet, texts: ReadonlyArray<{ at: Pt; value: string }> = [], ai: readonly AiRoomClaim[] = []): PlanSheet {
  const kind: SheetKind = sheet.source.kind;
  const rooms = sheet.items.filter((i): i is RegionItem => i.kind === 'room');
  const claimsOf = new Map<string, AiRoomClaim[]>();
  for (const c of ai) { const i = claimedRoom(rooms, c); if (i >= 0) claimsOf.set(rooms[i]!.id, [...(claimsOf.get(rooms[i]!.id) ?? []), c]); }
  const merged: string[] = [], vetoed: Array<{ id: string; use: RoomUse; area: number }> = [], conflicts: Array<{ id: string; use: RoomUse; with: string; area: number | null }> = [];
  const decided = new Map<string, UseDecision>();
  for (const room of rooms) {
    if (room.source === 'user') continue;
    const f = roomFeatures(sheet, room, texts);
    if (partsLabelled(f.labels)) merged.push(room.id);
    const mine = claimsOf.get(room.id) ?? [];
    const d = decideUse(useClaims(f, kind, mine.map((c) => c.use)), f.labels, mine);
    if (d.vetoed && f.areaM2 !== null) vetoed.push({ id: room.id, use: d.vetoed, area: Math.round(f.areaM2 * 10) / 10 });
    if (d.conflict) conflicts.push({ id: room.id, use: d.conflict.use, with: d.conflict.with, area: f.areaM2 === null ? null : Math.round(f.areaM2 * 10) / 10 });
    decided.set(room.id, d);
  }
  const items = sheet.items.map((i) => {
    const d = i.kind === 'room' ? decided.get(i.id) : undefined;
    if (!d || i.kind !== 'room') return i;
    const { useBy: _drop, ...rest } = i as RegionItem & { useBy?: string[] };
    void _drop;
    const out: RegionItem = { ...rest, use: d.use, certainty: d.certainty, ...(d.by.length ? { useBy: d.by } : {}) };
    if (d.name) out.name = d.name; else if (i.name && labelUse(i.name) !== null && labelUse(i.name) !== d.use) delete out.name;
    return out;
  });
  const flags = sheet.flags.filter((f) => !/^planRead\.flag\.(roomsMerged|useVetoed|labelConflict|labelOutscored)/.test(f.text));
  if (merged.length) flags.push(flag(`planRead.flag.roomsMerged|${merged.length}`, merged));
  for (const v of vetoed) flags.push(flag(`planRead.flag.useVetoed|use:${v.use}|${v.area}`, [v.id]));
  for (const c of conflicts) flags.push(flag(c.with === 'area' ? `planRead.flag.labelConflict|use:${c.use}|${c.area ?? '?'}` : `planRead.flag.labelOutscored|use:${c.use}|use:${c.with}`, [c.id]));
  return { ...sheet, items, flags };
}

