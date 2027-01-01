import type { Level } from '../model/grid';
import { modelStore } from '../store/model.svelte';
import { architecture } from '../store/architecture';
import { ownStoreyHeights } from '../store/storey-owner';
import { circulationLive, storedCirculations } from '../model/building/circulation-on-plan';
import { removeStructure } from './edit-structure';
import { buildingStarted, commitStructure, currentBuilding } from './project';
import { addStair } from './stairs';

const TOL = 1e-6;
export const LOWEST_STOREY = 1.8;

/** The height of a level to the next one, or null on the top one. */
export function storeyHeight(levelId: string): number | null {
  const all = [...(modelStore.grid?.levels ?? [])].sort((a, b) => a.z - b.z), i = all.findIndex((l) => l.id === levelId);
  return i >= 0 && all[i + 1] ? all[i + 1]!.z - all[i]!.z : null;
}

/**
 * A storey made taller or lower, with everything it holds up: the levels and the structure above it
 * move, what stands within it stretches, the rooms that filled it still do, and its stairs are made
 * again with the steps the new height asks for. One undo step.
 */
export function setStoreyHeight(levelId: string, height: number): boolean {
  const old = storeyHeight(levelId), from = modelStore.grid?.levels.find((l) => l.id === levelId);
  if (old === null || !from || !(height >= LOWEST_STOREY && height < 30)) return false;
  const d = height - old;
  if (Math.abs(d) < TOL) return true;
  const z0 = from.z, z1 = z0 + old, moved = (z: number) => (z >= z1 - TOL ? z + d : z > z0 + TOL ? z0 + ((z - z0) * height) / old : z);
  commitStructure(() => {
    const crossed = storedCirculations().filter((s) => Math.min(s.circulation.zFrom, s.circulation.zTo) < z1 - TOL && Math.max(s.circulation.zFrom, s.circulation.zTo) > z0 + TOL);
    const above = storedCirculations().filter((s) => Math.min(s.circulation.zFrom, s.circulation.zTo) >= z1 - TOL), again = crossed.flatMap((s) => {
      const e = currentBuilding().elements.find((x) => x.piece?.groupId === s.id), way = e?.piece?.way;
      return e && way ? [{ e, way, live: circulationLive(s), name: modelStore.model.groups.get(s.id)!.name, levelId: modelStore.grid!.levels.find((l) => Math.abs(l.z - Math.min(s.circulation.zFrom, s.circulation.zTo)) < 1e-3)?.id }] : [];
    });
    if (again.length) removeStructure(again.map((x) => x.e));
    for (const n of [...modelStore.nodes.values()]) { const z = n.z ?? 0, to = moved(z); if (Math.abs(to - z) > TOL) modelStore.updateNode(n.id, n.x, n.y, to); }
    const grid = modelStore.grid!;
    modelStore.setGrid({ ...grid, levels: grid.levels.map((l: Level) => ({ ...l, z: moved(l.z) })) });
    modelStore.setUnderlays(modelStore.underlays.map((u) => ({ ...u, z: moved(u.z) })));
    for (const s of above) { const g = modelStore.model.groups.get(s.id); if (g) modelStore.setGroupData(g.id, { ...(g.data ?? {}), circulation: { ...s.circulation, zFrom: s.circulation.zFrom + d, zTo: s.circulation.zTo + d } }); }
    for (const s of again) { const r = s.levelId && addStair(s.way.path, s.levelId, { width: s.way.width, waist: s.way.waist, live: s.live }); if (r && 'groupId' in r) modelStore.renameGroup(r.groupId, s.name); }
  }, () => {
    const a = architecture(), here = <T extends { levelId: string; z: number }>(x: T): T => ({ ...x, z: moved(x.z) });
    return {
      rooms: a.rooms.map((r) => ({ ...here(r), ...(r.levelId === levelId && Math.abs(r.height - old) < 1e-3 ? { height } : {}) })),
      ...(a.floors ? { floors: a.floors.map((f) => ({ ...here(f), ...(f.levelId === levelId && f.role === 'ceiling' ? { offset: Math.max(0, f.offset + d) } : {}) })) } : {}),
      ...(a.roofs ? { roofs: a.roofs.map(here) } : {}),
    };
  });
  return true;
}

/** PRO's table of storeys changes a building through here too. */
export const ownTheStoreys = (): void => ownStoreyHeights((id, h) => buildingStarted() && setStoreyHeight(id, h));
