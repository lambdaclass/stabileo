import { measurePoints, onPoint } from './dimensions';
import { architecture } from '../store/architecture';
import type { ArchFloor, ArchOpening, ArchRoof, ArchWall, ArchitectureData, Construction, OpeningType, Room } from '../engine/architecture/architecture';
import { polygonArea } from '../engine/physical/physical-frame';
import { roomObstacles, wallLines, type Building } from './building';
import { findRooms, innerPoint, roomAt } from './rooms';
import { roofProblem, type RoofProblem } from './roof';
import { directionOf, openingProblem, type OpeningProblem, type P2, type WallLine } from './wall-bodies';
import { commitArchitecture, currentBuilding, levelAbove, newId, nextMark } from './project';
import { copyRuns, removeRuns } from './network/route';

const near = (p: P2, q: P2, tol = 0.005) => Math.hypot(p.x - q.x, p.y - q.y) <= tol;
const round = (p: P2): P2 => ({ x: Math.round(p.x * 1e4) / 1e4, y: Math.round(p.y * 1e4) / 1e4 });
const levels = () => currentBuilding().levels;
const levelZ = (id: string) => levels().find((l) => l.id === id)?.z ?? 0;

export type WallProblem = 'short' | 'repeated' | OpeningProblem;

export interface NewWall { a: P2; b: P2; levelId: string; constructionId: string; topLevelId?: string; height?: number; exterior?: boolean }

export function wallProblem(w: Pick<NewWall, 'a' | 'b' | 'levelId'>, except?: string): WallProblem | null {
  const length = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
  if (length < 0.05) return 'short';
  const same = architecture().walls.some((x) => x.id !== except && x.levelId === w.levelId && ((near(x.a, w.a) && near(x.b, w.b)) || (near(x.a, w.b) && near(x.b, w.a))));
  return same ? 'repeated' : null;
}

export function addWall(w: NewWall): string | WallProblem {
  const problem = wallProblem(w);
  if (problem) return problem;
  const a = architecture(), id = newId('w'), z = levelZ(w.levelId), top = w.topLevelId ? levels().find((l) => l.id === w.topLevelId) : undefined;
  commitArchitecture({ walls: [...a.walls, {
    id, name: nextMark('MA', a.walls.map((x) => x.name)), levelId: w.levelId, z, a: round(w.a), b: round(w.b),
    height: top ? top.z - z : w.height ?? 2.7, constructionId: w.constructionId, ...(top ? { topLevelId: top.id } : {}), ...(w.exterior ? { exterior: true } : {}),
  }] });
  return id;
}
export const wallWasAdded = (r: string): boolean => !['short', 'repeated', 'outside', 'overlap', 'tooHigh', 'noType'].includes(r);

/** The wall along new ends, its doors and windows kept where they stand in the building. */
function withEnds(w: ArchWall, a: P2, b: P2): ArchWall {
  const was = directionOf(w), now = directionOf({ a, b });
  const openings = w.openings?.map((o) => {
    const p = { x: w.a.x + was.u.x * o.at, y: w.a.y + was.u.y * o.at };
    return { ...o, at: Math.round(((p.x - a.x) * now.u.x + (p.y - a.y) * now.u.y) * 1e4) / 1e4 };
  });
  return { ...w, a: round(a), b: round(b), ...(openings ? { openings } : {}) };
}

const lineOf = (w: ArchWall): WallLine => wallLines({ ...architecture(), walls: [w] }, levels())[0]!;

export function openingsProblem(w: ArchWall): OpeningProblem | null {
  const line = lineOf(w), types = architecture().openingTypes ?? [];
  for (const o of w.openings ?? []) { const p = openingProblem(line, o, w.openings!, types); if (p) return p; }
  return null;
}

/** Puts changed walls in, or says why none of them can change: an opening would be left out of its wall. */
function replaceWalls(changed: readonly ArchWall[]): WallProblem | null {
  for (const w of changed) {
    if (Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) < 0.05) return 'short';
    const p = openingsProblem(w);
    if (p) return p;
  }
  const by = new Map(changed.map((w) => [w.id, w]));
  commitArchitecture({ walls: architecture().walls.map((w) => by.get(w.id) ?? w) });
  return null;
}

export function updateWall(id: string, patch: Partial<Omit<ArchWall, 'id'>>): WallProblem | null {
  const w = architecture().walls.find((x) => x.id === id);
  if (!w) return null;
  const next: ArchWall = { ...w, ...patch };
  for (const k of ['topLevelId', 'topOffset', 'baseOffset', 'exterior', 'toRoof'] as const) if (k in patch && patch[k] === undefined) delete next[k];
  const line = lineOf(next);
  next.z = levelZ(next.levelId);
  next.height = line.z1 - line.z0;
  return replaceWalls([next]);
}

/** Moves a corner: every wall of the level ending there follows. */
export function moveCorner(levelId: string, from: P2, to: P2): WallProblem | null {
  const touched = architecture().walls.filter((w) => w.levelId === levelId && (near(w.a, from) || near(w.b, from)));
  return touched.length ? replaceWalls(touched.map((w) => withEnds(w, near(w.a, from) ? to : w.a, near(w.b, from) ? to : w.b))) : null;
}

/** Moves walls, and with them the ends of the walls that meet them. */
export function moveWalls(ids: readonly string[], d: P2): WallProblem | null {
  const set = new Set(ids), all = architecture().walls, moved = all.filter((w) => set.has(w.id));
  const corners = moved.flatMap((w) => [{ p: w.a, levelId: w.levelId }, { p: w.b, levelId: w.levelId }]);
  const shift = (p: P2): P2 => ({ x: p.x + d.x, y: p.y + d.y });
  const follows = (w: ArchWall, p: P2) => set.has(w.id) || corners.some((c) => c.levelId === w.levelId && near(c.p, p));
  const changed = all.filter((w) => follows(w, w.a) || follows(w, w.b)).map((w) => (set.has(w.id) ? { ...w, a: round(shift(w.a)), b: round(shift(w.b)) } : withEnds(w, follows(w, w.a) ? shift(w.a) : w.a, follows(w, w.b) ? shift(w.b) : w.b)));
  return changed.length ? replaceWalls(changed) : null;
}

export function splitWall(id: string, p: P2): [string, string] | null {
  const a = architecture(), w = a.walls.find((x) => x.id === id);
  if (!w) return null;
  const { u, length } = directionOf(w), s = (p.x - w.a.x) * u.x + (p.y - w.a.y) * u.y;
  if (s < 0.05 || s > length - 0.05) return null;
  const types = a.openingTypes ?? [], half = (o: ArchOpening) => (types.find((t) => t.id === o.typeId)?.width ?? 0) / 2;
  if ((w.openings ?? []).some((o) => Math.abs(o.at - s) < half(o))) return null;
  const cut = round({ x: w.a.x + u.x * s, y: w.a.y + u.y * s }), second = newId('w');
  const first: ArchWall = { ...w, b: cut, openings: (w.openings ?? []).filter((o) => o.at < s) };
  const rest: ArchWall = { ...w, id: second, name: nextMark('MA', a.walls.map((x) => x.name)), a: cut, openings: (w.openings ?? []).filter((o) => o.at > s).map((o) => ({ ...o, at: o.at - s })) };
  delete rest.ifcGuid;
  commitArchitecture({ walls: a.walls.flatMap((x) => (x.id === id ? [first, rest] : [x])) });
  return [id, second];
}

export function addOpening(wallId: string, typeId: string, at: number): string | OpeningProblem {
  const a = architecture(), w = a.walls.find((x) => x.id === wallId), type = (a.openingTypes ?? []).find((t) => t.id === typeId);
  if (!w || !type) return 'noType';
  const all = a.walls.flatMap((x) => x.openings ?? []).concat(Object.values(a.hosted ?? {}).flat());
  const prefix = type.kind === 'door' ? 'P' : 'V';
  const o: ArchOpening = { id: newId('o'), typeId, at: Math.round(at * 1e3) / 1e3, mark: nextMark(prefix, all.map((x) => x.mark ?? '')) };
  const problem = openingProblem(lineOf(w), o, w.openings ?? [], a.openingTypes ?? []);
  if (problem) return problem;
  replaceWalls([{ ...w, openings: [...(w.openings ?? []), o] }]);
  return o.id;
}

export function updateOpening(id: string, patch: Partial<Omit<ArchOpening, 'id'>>): OpeningProblem | WallProblem | null {
  const w = architecture().walls.find((x) => x.openings?.some((o) => o.id === id));
  return w ? replaceWalls([{ ...w, openings: w.openings!.map((o) => (o.id === id ? { ...o, ...patch } : o)) }]) : null;
}

export type RoomProblem = 'open' | 'taken';

const roomNumber = (levelId: string): string => {
  const index = Math.max(0, levels().findIndex((l) => l.id === levelId)), taken = new Set(architecture().rooms.map((r) => r.number));
  for (let n = 1; ; n++) { const t = `${index}${String(n).padStart(2, '0')}`; if (!taken.has(t)) return t; }
};

const roomHeight = (levelId: string): number => { const up = levelAbove(levelId, levels()); return up ? Math.round((up.z - levelZ(levelId)) * 1e3) / 1e3 : 2.7; };

export function addRoomAt(levelId: string, p: P2, name: string): string | RoomProblem {
  const a = architecture(), b = currentBuilding(), pieces = b.elements.flatMap((e) => (e.piece ? [e.piece] : []));
  const space = roomAt(findRooms(roomObstacles(a, b.levels, pieces, levelId)), p);
  if (!space) return 'open';
  if (a.rooms.some((r) => r.levelId === levelId && r.seed && roomAt([space], r.seed))) return 'taken';
  const id = newId('r');
  commitArchitecture({ rooms: [...a.rooms, { id, name, number: roomNumber(levelId), levelId, z: levelZ(levelId), outline: space.outline, ...(space.holes.length ? { holes: space.holes } : {}), height: roomHeight(levelId), seed: round(innerPoint(space.polygon)) }] });
  return id;
}

/** A room in every closed space of the level that has none; how many. */
export function addRoomsEverywhere(levelId: string, name: string): number {
  const a = architecture(), b = currentBuilding(), pieces = b.elements.flatMap((e) => (e.piece ? [e.piece] : []));
  const free = findRooms(roomObstacles(a, b.levels, pieces, levelId)).filter((s) => !a.rooms.some((r) => r.levelId === levelId && r.seed && roomAt([s], r.seed)));
  const index = Math.max(0, b.levels.findIndex((l) => l.id === levelId)), taken = new Set(a.rooms.map((r) => r.number));
  let n = 0;
  const number = () => { let t: string; do t = `${index}${String(++n).padStart(2, '0')}`; while (taken.has(t)); return t; };
  const rooms = free.map((s): Room => ({ id: newId('r'), name, number: number(), levelId, z: levelZ(levelId), outline: s.outline, ...(s.holes.length ? { holes: s.holes } : {}), height: roomHeight(levelId), seed: round(innerPoint(s.polygon)) }));
  if (rooms.length) commitArchitecture({ rooms: [...a.rooms, ...rooms] });
  return rooms.length;
}

/** Writes each room's outline as its walls stand now, for the programs and the sheets that read the stored one. */
export function settledRooms(b: Building, rooms: readonly Room[]): Room[] {
  return rooms.map((r) => {
    const space = b.byUid.get(r.id)?.space;
    if (!space) return r;
    const { holes: _old, ...rest } = r;
    return { ...rest, outline: space.outline, ...(space.holes.length ? { holes: space.holes } : {}) };
  });
}

export const updateRoom = (id: string, patch: Partial<Omit<Room, 'id'>>): void => commitArchitecture({ rooms: architecture().rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

export function addFloor(f: { levelId: string; outline: P2[]; holes?: P2[][]; role: ArchFloor['role']; constructionId: string; offset: number; roomId?: string }): string | null {
  if (f.outline.length < 3 || Math.abs(polygonArea({ outer: f.outline.map((p) => [p.x, p.y]), holes: [] })) < 0.01) return null;
  const a = architecture(), id = newId('f'), prefix = f.role === 'floor' ? 'S' : 'CR';
  commitArchitecture({ floors: [...(a.floors ?? []), { id, name: nextMark(prefix, (a.floors ?? []).map((x) => x.name)), ...f, z: levelZ(f.levelId) }] });
  return id;
}
export const updateFloor = (id: string, patch: Partial<Omit<ArchFloor, 'id'>>): void => commitArchitecture({ floors: (architecture().floors ?? []).map((f) => (f.id === id ? { ...f, ...patch } : f)) });

export function addRoof(r: { levelId: string; outline: P2[]; slopes: number[]; offset: number; constructionId: string }): string | RoofProblem {
  const problem = roofProblem(r.outline, r.slopes);
  if (problem) return problem;
  const a = architecture(), id = newId('c');
  commitArchitecture({ roofs: [...(a.roofs ?? []), { id, name: nextMark('CU', (a.roofs ?? []).map((x) => x.name)), ...r, z: levelZ(r.levelId) }] });
  return id;
}
export function updateRoof(id: string, patch: Partial<Omit<ArchRoof, 'id'>>): RoofProblem | null {
  const a = architecture(), r = (a.roofs ?? []).find((x) => x.id === id);
  if (!r) return null;
  const next = { ...r, ...patch }, problem = roofProblem(next.outline, next.slopes);
  if (!problem) commitArchitecture({ roofs: a.roofs!.map((x) => (x.id === id ? next : x)) });
  return problem;
}

export function addSeparator(levelId: string, a: P2, b: P2): string | null {
  if (near(a, b, 0.05)) return null;
  const id = newId('x');
  commitArchitecture({ separators: [...(architecture().separators ?? []), { id, levelId, a: round(a), b: round(b) }] });
  return id;
}
export function addSection(a: P2, b: P2, depth: number): string | null {
  if (near(a, b, 0.05)) return null;
  const list = architecture().sections ?? [], id = newId('k');
  const letter = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)).find((c) => !list.some((s) => s.name === c)) ?? String(list.length + 1);
  commitArchitecture({ sections: [...list, { id, name: letter, a: round(a), b: round(b), depth }] });
  return id;
}
export const updateSection = (id: string, patch: { name?: string; depth?: number; a?: P2; b?: P2 }): void => commitArchitecture({ sections: (architecture().sections ?? []).map((s) => (s.id === id ? { ...s, ...patch } : s)) });

export function removeArchitecture(uids: readonly string[]): number {
  const a = architecture(), set = new Set(uids);
  const keep = <T extends { id: string }>(l: readonly T[] | undefined) => (l ?? []).filter((x) => !set.has(x.id));
  const walls = keep(a.walls).map((w) => (w.openings?.some((o) => set.has(o.id)) ? { ...w, openings: w.openings.filter((o) => !set.has(o.id)) } : w));
  const next = { walls, rooms: keep(a.rooms), floors: keep(a.floors), roofs: keep(a.roofs), separators: keep(a.separators), sections: keep(a.sections), dimensions: keep(a.dimensions) };
  const count = (x: { walls: ArchWall[]; rooms: unknown[]; floors?: unknown[]; roofs?: unknown[]; separators?: unknown[]; sections?: unknown[]; dimensions?: unknown[] }) => x.walls.length + x.walls.reduce((s, w) => s + (w.openings?.length ?? 0), 0) + x.rooms.length + (x.floors?.length ?? 0) + (x.roofs?.length ?? 0) + (x.separators?.length ?? 0) + (x.sections?.length ?? 0) + (x.dimensions?.length ?? 0);
  const runs = new Set(a.network?.runs.filter((r) => set.has(r.id)).map((r) => r.id));
  const removed = count(a) - count(next) + runs.size;
  if (removed) commitArchitecture({ ...next, ...(a.network && runs.size ? { network: removeRuns(a.network, levels(), runs) } : {}) });
  return removed;
}

export const saveConstruction = (c: Construction): void => { const l = architecture().constructions; commitArchitecture({ constructions: l.some((x) => x.id === c.id) ? l.map((x) => (x.id === c.id ? c : x)) : [...l, c] }); };
export function constructionInUse(id: string): number {
  const a = architecture();
  return [...a.walls, ...(a.floors ?? []), ...(a.roofs ?? [])].filter((x) => x.constructionId === id).length;
}
export const removeConstruction = (id: string): boolean => { if (constructionInUse(id)) return false; commitArchitecture({ constructions: architecture().constructions.filter((c) => c.id !== id) }); return true; };

/** Changes a door or window type everywhere, unless one of them would no longer fit its wall. */
export function saveOpeningType(t: OpeningType): { problem: OpeningProblem; wall: string } | null {
  const a = architecture(), list = a.openingTypes ?? [], next = list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? t : x)) : [...list, t];
  for (const w of a.walls) for (const o of w.openings ?? []) {
    if (o.typeId !== t.id) continue;
    const problem = openingProblem(lineOf(w), o, w.openings!, next);
    if (problem) return { problem, wall: w.name };
  }
  commitArchitecture({ openingTypes: next });
  return null;
}
export const openingTypeInUse = (id: string): number => architecture().walls.flatMap((w) => w.openings ?? []).concat(Object.values(architecture().hosted ?? {}).flat()).filter((o) => o.typeId === id).length;
export const removeOpeningType = (id: string): boolean => { if (openingTypeInUse(id)) return false; commitArchitecture({ openingTypes: (architecture().openingTypes ?? []).filter((t) => t.id !== id) }); return true; };

type Copied = Pick<ArchitectureData, 'walls' | 'rooms' | 'network'> & Required<Pick<ArchitectureData, 'floors' | 'separators' | 'dimensions'>>;

/** A level's architecture as it stands on others, in place of what they had; walls that reached the next level reach theirs. */
export function architectureCopied(a: ArchitectureData, from: string, targets: readonly string[]): { next: Copied; n: number } {
  const lv = levels(), up = levelAbove(from, lv);
  const kept = <T extends { levelId: string }>(l: readonly T[] | undefined) => (l ?? []).filter((x) => !targets.includes(x.levelId));
  const next: Copied = { walls: kept(a.walls), rooms: kept(a.rooms), floors: kept(a.floors), separators: kept(a.separators), dimensions: kept(a.dimensions) };
  let n = 0;
  for (const levelId of targets) {
    const z = levelZ(levelId), above = levelAbove(levelId, lv), index = lv.findIndex((l) => l.id === levelId);
    for (const w of a.walls.filter((x) => x.levelId === from)) {
      const { ifcGuid: _g, topLevelId, ...rest } = w, follows = topLevelId !== undefined && topLevelId === up?.id && above;
      next.walls.push({ ...rest, id: newId('w'), name: nextMark('MA', [...a.walls, ...next.walls].map((x) => x.name)), levelId, z, height: follows ? above.z - z : w.height, ...(follows ? { topLevelId: above.id } : {}), ...(w.openings ? { openings: w.openings.map((o) => ({ ...o, id: newId('o') })) } : {}) });
      n++;
    }
    for (const r of a.rooms.filter((x) => x.levelId === from)) { const { ifcGuid: _g, ...rest } = r; next.rooms.push({ ...rest, id: newId('r'), levelId, z, ...(r.number ? { number: `${index}${r.number.slice(1)}` } : {}) }); n++; }
    for (const f of (a.floors ?? []).filter((x) => x.levelId === from)) { const { ifcGuid: _g, roomId: _r, ...rest } = f; next.floors.push({ ...rest, id: newId('f'), levelId, z }); n++; }
    for (const s of (a.separators ?? []).filter((x) => x.levelId === from)) { next.separators.push({ ...s, id: newId('x'), levelId }); n++; }
    for (const s of (a.dimensions ?? []).filter((x) => x.levelId === from)) next.dimensions.push({ ...s, id: newId('q'), levelId });
  }
  if (a.network) { const copied = copyRuns(a.network, lv, from, targets, newId); next.network = copied.net; n += copied.n; }
  return { next, n };
}

export function addDimension(levelId: string, a: P2, b: P2, offset: number): string | null {
  if (near(a, b, 0.02)) return null;
  const id = newId('q'), points = measurePoints(currentBuilding(), levelId);
  commitArchitecture({ dimensions: [...(architecture().dimensions ?? []), { id, levelId, a: round(a), b: round(b), offset: Math.round(offset * 1000) / 1000, held: [onPoint(a, points), onPoint(b, points)] }] });
  return id;
}
