import { constructionProps, type ArchitectureData } from '../engine/architecture/architecture';
import { roomMeasure, type Building, type BuildingElement } from './building';
import { directionOf } from './wall-bodies';

export interface TakeoffRow { key: string; group: 'architecture' | 'structure'; kind: string; type: string; count: number; length: number; area: number; volume: number; /** kN. */ weight: number | null; uids: string[] }

const lengthOf = (e: BuildingElement): number => {
  const axis = e.line ?? e.piece?.axis;
  if (axis && e.kind !== 'door' && e.kind !== 'window') return directionOf(axis).length;
  return e.kind === 'column' && e.box ? e.box[5] - e.box[2] : 0;
};

/** What the building is made of, by kind and type, measured on the solids as built. */
export function takeoff(b: Building, a: ArchitectureData, density: (materialId: number) => number | undefined, levelId?: string): TakeoffRow[] {
  const rows = new Map<string, TakeoffRow>();
  for (const e of b.elements) {
    if (e.kind === 'room' || (levelId && e.levelId !== levelId)) continue;
    const type = e.typeName || e.piece?.section || '—', key = `${e.source}|${e.kind}|${type}`;
    const row = rows.get(key) ?? { key, group: e.source === 'structure' && e.kind !== 'door' && e.kind !== 'window' ? 'structure' as const : 'architecture' as const, kind: e.kind, type, count: 0, length: 0, area: 0, volume: 0, weight: 0, uids: [] };
    const c = a.constructions.find((x) => x.id === (e.wall ?? e.floor ?? e.roof)?.constructionId), p = c && constructionProps(c);
    const gamma = p && p.thickness > 0 && p.weight > 0 ? p.weight / p.thickness : e.piece?.materialId !== undefined ? density(e.piece.materialId) : undefined;
    row.count++; row.length += lengthOf(e); row.volume += e.volume; row.uids.push(e.uid);
    row.area += e.area ?? (e.piece?.thickness ? e.volume / e.piece.thickness : 0);
    row.weight = row.weight === null || gamma === undefined ? null : row.weight + gamma * e.volume;
    rows.set(key, row);
  }
  const order = ['wall', 'floor', 'ceiling', 'roof', 'door', 'window', 'column', 'beam', 'brace', 'slab', 'stair', 'ramp', 'footing'];
  return [...rows.values()].sort((p, q) => p.group.localeCompare(q.group) || order.indexOf(p.kind) - order.indexOf(q.kind) || p.type.localeCompare(q.type));
}

export interface RoomRow { uid: string; number: string; name: string; levelId: string; use?: string; area: number; perimeter: number; walls: number; volume: number; height: number; closed: boolean; finishes: { floor?: string; walls?: string; ceiling?: string } }
export const roomRows = (b: Building): RoomRow[] => b.elements.filter((e) => e.room).map((e) => {
  const m = roomMeasure(e), r = e.room!;
  return { uid: e.uid, number: r.number ?? '', name: r.name, levelId: r.levelId, ...(r.use ? { use: r.use } : {}), ...m, height: r.height, closed: e.space !== null, finishes: r.finishes ?? {} };
});

export interface OpeningRow { type: string; kind: 'door' | 'window'; width: number; height: number; sill: number; count: number; marks: string[]; uids: string[] }
export function openingRows(b: Building): OpeningRow[] {
  const rows = new Map<string, OpeningRow>();
  for (const e of b.elements) {
    if (!e.opening || !e.line) continue;
    const o = e.opening, width = o.s1 - o.s0, height = o.z1 - o.z0, sill = o.z0 - e.line.z0, kind = e.kind === 'door' ? 'door' as const : 'window' as const;
    const key = [kind, e.typeName, width.toFixed(3), height.toFixed(3), sill.toFixed(3)].join('|');
    const r = rows.get(key) ?? { type: e.typeName ?? '—', kind, width, height, sill, count: 0, marks: [], uids: [] };
    r.count++; if (e.mark && e.mark !== e.typeName) r.marks.push(e.mark); r.uids.push(e.uid); rows.set(key, r);
  }
  return [...rows.values()].sort((p, q) => p.kind.localeCompare(q.kind) || p.type.localeCompare(q.type, undefined, { numeric: true }));
}

/** Rows as CSV a spreadsheet opens in the reader's language: its decimal sign, and semicolons where that is a comma. */
export function csv(head: string[], rows: ReadonlyArray<ReadonlyArray<string | number>>, locale: string): string {
  const comma = (1.5).toLocaleString(locale).includes(','), sep = comma ? ';' : ',';
  const cell = (v: string | number) => (typeof v === 'number' ? (comma ? String(v).replace('.', ',') : String(v)) : /^[=+\-@\t\r]/.test(v) ? `"'${v.replace(/"/g, '""')}"` : /["\n;,]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return `\uFEFF${[head, ...rows].map((r) => r.map(cell).join(sep)).join('\r\n')}\r\n`;
}
