import { modelStore } from '../../store/model.svelte';
import { architecture } from '../../store/architecture';
import type { ArchitectureData } from '../../engine/architecture/architecture';
import { addSlab } from '../edit-structure';
import { addStair, cutSlab } from '../stairs';
import { commitArchitecture, newId, nextMark } from '../project';
import { readArchitecture, type ReadArchitecture } from './read';
import { parseIfc } from '../../ifc/ifc-parser';
import { IFC_IMPORT_DEFAULTS, replaceWithIfcBuilding } from '../../ifc/ifc-import';

export interface ImportCounts { walls: number; openings: number; rooms: number; floors: number; roofs: number; levels: number; replaced: number }

/**
 * Takes a read architecture into the project in one undo step. Levels are matched by height; what
 * the project already has with the same IFC identity is replaced, so reading a file again updates
 * it instead of doubling it.
 */
export function importArchitecture(r: ReadArchitecture): ImportCounts {
  const a = architecture(), levels = [...(modelStore.grid?.levels ?? [])], id = new Map<string, string>();
  let added = 0;
  for (const l of r.levels) {
    const same = levels.find((x) => Math.abs(x.z - l.z) < 0.02);
    if (!same) { levels.push({ ...l }); added++; }
    id.set(l.id, same?.id ?? l.id);
  }
  const constructions = [...a.constructions], openingTypes = [...(a.openingTypes ?? [])];
  for (const c of r.constructions) {
    const same = constructions.find((x) => x.kind === c.kind && x.name === c.name && JSON.stringify(x.layers) === JSON.stringify(c.layers));
    const own = same?.id ?? newId('t');
    if (!same) constructions.push({ ...c, id: own });
    id.set(c.id, own);
  }
  for (const t of r.openingTypes) {
    const same = openingTypes.find((x) => x.kind === t.kind && x.name === t.name && Math.abs(x.width - t.width) < 1e-3 && Math.abs(x.height - t.height) < 1e-3);
    const own = same?.id ?? newId('t');
    if (!same) openingTypes.push({ ...t, id: own });
    id.set(t.id, own);
  }
  const to = (x: string) => id.get(x) ?? x;
  const had = new Map<string, string>();
  const known = (l: ReadonlyArray<{ id: string; ifcGuid?: string }> | undefined) => { for (const x of l ?? []) if (x.ifcGuid) had.set(x.ifcGuid, x.id); };
  known(a.walls); known(a.rooms); known(a.floors); known(a.roofs);
  let replaced = 0;
  const own = (g: string | undefined, prefix: string) => { const was = g ? had.get(g) : undefined; if (was) replaced++; return was ?? newId(prefix); };
  const names = a.walls.map((w) => w.name), merge = <T extends { id: string }>(old: readonly T[] | undefined, next: T[]): T[] => { const ids = new Set(next.map((x) => x.id)); return [...(old ?? []).filter((x) => !ids.has(x.id)), ...next]; };
  const walls = r.walls.map((w) => {
    const name = w.name || nextMark('MA', names); names.push(name);
    return { ...w, id: own(w.ifcGuid, 'w'), name, levelId: to(w.levelId), constructionId: to(w.constructionId), ...(w.topLevelId ? { topLevelId: to(w.topLevelId) } : {}), ...(w.openings ? { openings: w.openings.map((o) => ({ ...o, id: newId('o'), typeId: to(o.typeId) })) } : {}) };
  });
  const line = (s: { levelId: string; a: { x: number; y: number }; b: { x: number; y: number } }) => [s.levelId, ...[s.a, s.b].map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).sort()].join('|'), drawn = new Set((a.separators ?? []).map(line));
  const parted = r.separators.map((s) => ({ ...s, levelId: to(s.levelId) })).filter((s) => !drawn.has(line(s)));
  const next: Partial<ArchitectureData> = {
    ...(parted.length ? { separators: [...(a.separators ?? []), ...parted.map((s) => ({ ...s, id: newId('s') }))] } : {}),
    constructions, openingTypes, walls: merge(a.walls, walls),
    rooms: merge(a.rooms, r.rooms.map((x) => ({ ...x, id: own(x.ifcGuid, 'r'), levelId: to(x.levelId) }))),
    floors: merge(a.floors, r.floors.map((x) => ({ ...x, id: own(x.ifcGuid, 'f'), levelId: to(x.levelId), constructionId: to(x.constructionId) }))),
    roofs: merge(a.roofs, r.roofs.map((x) => ({ ...x, id: own(x.ifcGuid, 'c'), levelId: to(x.levelId), constructionId: to(x.constructionId) }))),
  };
  modelStore.batchViews(() => {
    if (added) modelStore.setGrid({ axes: modelStore.grid?.axes ?? [], levels: levels.sort((p, q) => p.z - q.z) });
    commitArchitecture(next);
  });
  return { walls: r.walls.length, openings: r.walls.reduce((s, w) => s + (w.openings?.length ?? 0), 0), rooms: r.rooms.length, floors: r.floors.length, roofs: r.roofs.length, levels: added, replaced };
}

/**
 * A whole building from a file, in one undo step. Its structure comes in through PRO's own reading,
 * and only into an empty project, whose levels become the file's: the partitions and the roof, which that reading would take for
 * walls and slabs that carry, are left to the architecture. Any other project takes the
 * architecture alone.
 */
export async function importBuilding(data: ArrayBuffer, opts: { wasmPath?: string } = {}): Promise<{ counts: ImportCounts; structure: number; unread: ReadArchitecture['unread'] }> {
  const arch = await readArchitecture(data, opts), had = architecture();
  const alone = ![modelStore.elements.size, modelStore.quads.size, modelStore.plates.size, had.walls.length, had.rooms.length, had.floors?.length ?? 0, had.roofs?.length ?? 0].some((n) => n > 0);
  const file = alone ? await parseIfc(data, opts) : null, claimed = new Set(arch.claimed);
  const read = file && { ...file, surfaces: file.surfaces.filter((s) => !s.globalId || !claimed.has(s.globalId)), stairs: file.stairs.filter((s) => !s.globalId || !claimed.has(s.globalId)) };
  const name = modelStore.model.name;
  let counts!: ImportCounts, structure = 0;
  modelStore.batch(() => {
    if (read && (read.members.length || read.surfaces.length)) {
      replaceWithIfcBuilding(read, { ...IFC_IMPORT_DEFAULTS }, name);
      commitArchitecture({ constructions: had.constructions, openingTypes: had.openingTypes ?? [], weights: had.weights ?? { on: true } });
      const level = (id: string) => { const z = arch.levels.find((l) => l.id === id)!.z; return modelStore.grid!.levels.find((l) => Math.abs(l.z - z) < 2e-3)!.id; };
      for (const s of arch.drawn.slabs) { const r = addSlab(s.points, level(s.levelId), s.thickness); if ('groupId' in r) cutSlab(r.groupId, s.holes); }
      for (const s of arch.drawn.stairs) addStair(s.path, level(s.levelId), { width: s.width, waist: s.waist, live: 3 });
      structure = read.members.length + read.surfaces.length + read.stairs.length + arch.drawn.slabs.length + arch.drawn.stairs.length;
    }
    counts = importArchitecture(arch);
  });
  return { counts, structure, unread: structure ? arch.unread.filter((u) => u.reason !== 'bearing') : arch.unread };
}
