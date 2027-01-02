import { copyToLevels } from '../model/building/copy-levels';
import { modelStore } from '../store/model.svelte';
import type { HostedOpenings } from '../engine/architecture/architecture';
import { architectureCopied } from './edit-architecture';
import { commitArchitecture, commitStructure, currentBuilding, levelAbove, newId } from './project';
import { copyStairs } from './stairs';
import { architecture } from '../store/architecture';
import type { BuildingElement } from './building';

export interface StoreyCopy { architecture: number; structure: number; /** Levels whose storey has another height, or none, where the structure was not copied. */ other: string[] }

const same = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-3;
const alike = (e: BuildingElement, f: BuildingElement) => !!e.line && !!f.line && ((same(e.line.a, f.line.a) && same(e.line.b, f.line.b)) || (same(e.line.a, f.line.b) && same(e.line.b, f.line.a)));

/**
 * A whole storey on other levels in one step: its walls, rooms and floors in place of theirs, and its
 * columns, bearing walls, beams and slabs added to what they have. PRO copies a structure by the level
 * that closes the storey, so the one over each level is what it is asked for.
 */
export function copyStorey(from: string, to: readonly string[]): StoreyCopy {
  const { levels } = currentBuilding(), base = levels.find((l) => l.id === from), up = levelAbove(from, levels), targets = to.filter((id) => id !== from && levels.some((l) => l.id === id));
  if (!base || !targets.length) return { architecture: 0, structure: 0, other: [] };
  const height = up ? up.z - base.z : NaN, fits = (id: string) => { const top = levelAbove(id, levels), z = levels.find((l) => l.id === id)!.z; return top && Math.abs(top.z - z - height) < 1e-3 ? top.id : null; };
  const has = currentBuilding().elements.some((e) => e.source === 'structure' && !e.opening && (['column', 'wall', 'brace'].includes(e.kind) ? e.levelId === from : ['beam', 'slab'].includes(e.kind) && e.levelId === up?.id));
  const tops = has ? targets.map(fits).filter((x): x is string => !!x) : [], other = has ? targets.filter((id) => !fits(id)).map((id) => levels.find((l) => l.id === id)!.name) : [];
  if (!tops.length) { const { next, n } = architectureCopied(architecture(), from, targets); commitArchitecture(next); return { architecture: n, structure: 0, other }; }
  let made = 0;
  const z = (id: string) => levels.find((l) => l.id === id)!.z, below = (top: string) => levels.filter((l) => l.z < z(top) - 1e-6).at(-1)!.z;
  const structure = commitStructure(() => copyToLevels(modelStore.grid!, { from: up!.id, to: tops, kinds: ['column', 'wall', 'beam', 'brace', 'slab'] }).copied + copyStairs({ z0: base.z, z1: up!.z }, tops.map((t) => ({ z0: below(t), z1: z(t) }))), (_n, before) => {
    const { next, n } = architectureCopied(before, from, targets);
    made = n;
    return { ...next, hosted: hostedCopied(before.hosted ?? {}, from, targets) };
  });
  return { architecture: made, structure, other };
}

/** The doors and windows of each bearing wall, on the wall that now stands over or under it. */
function hostedCopied(hosted: HostedOpenings, from: string, targets: readonly string[]): HostedOpenings {
  const walls = currentBuilding().elements.filter((e) => e.source === 'structure' && e.kind === 'wall'), out = { ...hosted };
  for (const w of walls.filter((e) => e.levelId === from && hosted[e.uid]?.length)) for (const t of walls.filter((e) => targets.includes(e.levelId) && alike(e, w) && !out[e.uid]?.length)) out[t.uid] = hosted[w.uid]!.map((o) => ({ ...o, id: newId('o') }));
  return out;
}
