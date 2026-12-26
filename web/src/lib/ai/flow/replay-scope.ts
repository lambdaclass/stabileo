import { footprintOf, rows, type Snap, text } from './footprint';
import type { ReplayPart } from '../build-replay.svelte';

const SHELLS = [['quads', 'q'], ['plates', 'p'], ['groups', 'P']] as const;

/**
 * What to draw piece by piece when `after` takes the place of `before` on the canvas: the members
 * and shells that are new or changed, with the rest standing. Null when it is another model, which
 * goes up whole; an edit is never that, however much of the model it reaches.
 */
export function replayPart(before: Snap | null, after: Snap, edits: boolean): ReplayPart | null {
  if (!before || !rows(before, 'elements').size && !SHELLS.some(([key]) => rows(before, key).size)) return null;
  const f = footprintOf(before, after), shells: string[] = [];
  const wasNode = rows(before, 'nodes'), node = rows(after, 'nodes'), wasMaterial = rows(before, 'materials'), material = rows(after, 'materials');
  let same = f.same, gone = f.removed;
  for (const [key, mark] of SHELLS) {
    const was = rows(before, key), now = rows(after, key);
    for (const [id, s] of now) {
      const old = was.get(id), corners = (s.nodes ?? (s.members as { nodes?: unknown } | undefined)?.nodes ?? []) as number[];
      const stands = old !== undefined && (old === s || text(old) === text(s))
        && corners.every((n) => wasNode.get(n) === node.get(n) || text(wasNode.get(n)) === text(node.get(n)))
        && text(wasMaterial.get(Number(s.materialId))) === text(material.get(Number(s.materialId)));
      if (stands) same++;
      else shells.push(`${mark}${id}`);
    }
    gone += [...was.keys()].filter((id) => !now.has(id)).length;
  }
  if (!edits && same * 2 < same + f.touched.length + shells.length + gone) return null;
  return { elements: new Set(f.touched), shells: new Set(shells) };
}
