import { modelStore } from '../../store/model.svelte';
import { architecture } from '../../store/architecture';
import type { ArchitectureData } from '../../engine/architecture/architecture';
import { commitArchitecture, newId, nextMark } from '../project';
import type { ReadArchitecture } from './read';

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
  const next: Partial<ArchitectureData> = {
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
