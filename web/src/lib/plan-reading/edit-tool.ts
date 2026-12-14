import { area, centroid } from './geometry';
import { newId } from './ops';
import { ROOM_USES, REGION_KINDS, type PlanItem, type PlanLevel, type PlanReading, type RegionItem, type RoomUse } from './types';

export const EDIT_PLAN_TOOL = 'edit_plan_reading';

const ROLES = ['plan', 'structure', 'section', 'elevation', 'site', 'other'] as const;

export function editPlanToolDefinition() {
  return {
    name: EDIT_PLAN_TOOL,
    description: 'Correct the plan reading as the engineer asks, by the ids in it. Only what they asked; nothing else changes.',
    input_schema: {
      type: 'object',
      properties: {
        rooms: { type: 'array', description: 'Rooms or regions renamed, given a use, or turned into another kind', items: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, use: { type: 'string', enum: [...ROOM_USES] }, kind: { type: 'string', enum: [...REGION_KINDS] } }, required: ['id'] } },
        walls: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, bearing: { type: 'string', enum: ['unknown', 'bearing', 'nonBearing'] }, exterior: { type: 'boolean' } }, required: ['id'] } },
        delete: { type: 'array', items: { type: 'string' }, description: 'Ids of items to remove' },
        sheets: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, role: { type: 'string', enum: [...ROLES] }, name: { type: 'string' } }, required: ['id'] } },
        levels: { type: 'array', description: 'The whole list of levels when they change, bottom up', items: { type: 'object', properties: { name: { type: 'string' }, elevation_m: { type: 'number' }, height_m: { type: 'number' }, repeats: { type: 'integer' }, sheet: { type: 'string', description: 'Sheet id' } }, required: ['name', 'elevation_m', 'height_m'] } },
        answer: { type: 'string', description: 'One sentence to the engineer, in their language: what was changed, or why it could not be' },
      },
      required: ['answer'],
    },
  };
}

const f1 = (v: number) => (Math.round(v * 10) / 10).toString();

export function readingDigest(r: PlanReading): string {
  const out: string[] = [];
  for (const s of r.sheets) {
    const k = s.scale.metresPerUnit;
    out.push(`Sheet ${s.id} "${s.name}" (${s.role}${k ? '' : ', no scale'}):`);
    const regions = s.items.filter((i): i is RegionItem => 'outline' in i);
    const walls = s.items.filter((i) => i.kind === 'wall');
    const ext = (() => {
      const pts = regions.flatMap((x) => x.outline);
      if (!pts.length) return null;
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    })();
    const where = (x: RegionItem) => {
      if (!ext) return '';
      const [cx, cy] = centroid(x.outline);
      const h = (cx - ext.x0) / ((ext.x1 - ext.x0) || 1), v = (cy - ext.y0) / ((ext.y1 - ext.y0) || 1);
      const top = s.source.kind === 'dxf' ? v > 0.66 : v < 0.33, bottom = s.source.kind === 'dxf' ? v < 0.33 : v > 0.66;
      return [top ? 'top' : bottom ? 'bottom' : '', h < 0.33 ? 'left' : h > 0.66 ? 'right' : ''].filter(Boolean).join(' ') || 'middle';
    };
    for (const x of regions) out.push(`  ${x.id} ${x.kind}${x.name ? ` "${x.name}"` : ''}${x.kind === 'room' ? ` ${x.use ?? 'unknown'}` : ''}${k ? ` ${f1(area(x.outline) * k * k)} m²` : ''} ${where(x)}`);
    if (walls.length) out.push(`  walls: ${walls.map((w) => `${w.id}${w.kind === 'wall' && w.exterior ? ' ext' : ''}${w.kind === 'wall' && w.bearing !== 'unknown' ? ` ${w.bearing}` : ''}`).join(', ')}`);
  }
  out.push('Levels: ' + (r.levels.map((l) => `${l.name} at ${f1(l.elevationM)} m, ${f1(l.heightM)} m high${l.repeats > 1 ? ` ×${l.repeats}` : ''}, sheet ${l.sheetId ?? 'none'}`).join('; ') || 'none'));
  return out.join('\n');
}

export function editPlanSystemPrompt(locale: string): string {
  return `You correct a reading of architectural drawings for a structural engineer, before any structure. Call ${EDIT_PLAN_TOOL} once with only what they ask, referring to the ids listed. Positions are given as top/bottom/left/right of each sheet. A typical floor repeated n times is one level with repeats n. If what they ask is not in the reading or needs drawing, change nothing and say so in answer. Answer in the locale ${locale}.`;
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined);
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : []);

export function applyPlanEdit(r: PlanReading, raw: Record<string, unknown>): { reading: PlanReading; changed: number; answer: string } {
  let changed = 0;
  const gone = new Set(Array.isArray(raw.delete) ? raw.delete.filter((x): x is string => typeof x === 'string') : []);
  const rooms = new Map(list(raw.rooms).map((x) => [String(x.id), x]));
  const walls = new Map(list(raw.walls).map((x) => [String(x.id), x]));
  const sheets = new Map(list(raw.sheets).map((x) => [String(x.id), x]));
  const next: PlanReading = {
    ...r,
    sheets: r.sheets.map((s) => {
      const sc = sheets.get(s.id);
      const role = sc && (ROLES as readonly string[]).includes(String(sc.role)) ? (sc.role as typeof ROLES[number]) : s.role;
      const name = str(sc?.name) ?? s.name;
      if (role !== s.role || name !== s.name) changed++;
      const items = s.items.flatMap((i): PlanItem[] => {
        if (gone.has(i.id)) { changed++; return []; }
        const rc = rooms.get(i.id);
        if (rc && 'outline' in i) {
          const kind = (REGION_KINDS as readonly string[]).includes(String(rc.kind)) ? (rc.kind as RegionItem['kind']) : i.kind;
          const use = (ROOM_USES as readonly string[]).includes(String(rc.use)) ? (rc.use as RoomUse) : i.use;
          changed++;
          return [{ ...i, kind, ...(str(rc.name) ? { name: str(rc.name) } : {}), ...(use ? { use } : {}), certainty: 'read', source: 'user' }];
        }
        const wc = walls.get(i.id);
        if (wc && i.kind === 'wall') {
          changed++;
          return [{ ...i, ...(wc.bearing === 'bearing' || wc.bearing === 'nonBearing' || wc.bearing === 'unknown' ? { bearing: wc.bearing } : {}), ...(typeof wc.exterior === 'boolean' ? { exterior: wc.exterior || undefined } : {}), source: 'user' }];
        }
        return [i];
      });
      return { ...s, role, name, items, flags: s.flags.map((f) => (f.itemIds.length && f.itemIds.every((x) => gone.has(x)) ? { ...f, resolved: true } : f)) };
    }),
  };
  const lv = list(raw.levels);
  if (lv.length) {
    const levels: PlanLevel[] = lv.flatMap((x) => {
      const e = Number(x.elevation_m), h = Number(x.height_m);
      if (!Number.isFinite(e) || !(h >= 1.8 && h <= 20)) return [];
      const sheet = typeof x.sheet === 'string' && next.sheets.some((s) => s.id === x.sheet) ? x.sheet : null;
      return [{ id: newId('l'), name: str(x.name) ?? '?', elevationM: e, heightM: h, sheetId: sheet, repeats: Math.min(200, Math.max(1, Math.floor(Number(x.repeats) || 1))) }];
    });
    if (levels.length) { next.levels = levels; changed++; }
  }
  return { reading: next, changed, answer: typeof raw.answer === 'string' ? raw.answer.trim().slice(0, 400) : '' };
}
