import { RECIPES } from '../pro/library/recipes';
import { applyPoint, type Vec3 } from '../model/edit/affine';
import { buildPreview, type ExamplePreview, type PreviewSource } from './preview-geometry';

/** A recipe as it installs: every piece placed where it goes, with its own members, shells and supports. */
export function recipeSource(id: string): PreviewSource {
  const pieces = RECIPES[id]?.({ contents: false, names: { contents: '', columnSection: '', dead: '' }, preview: true });
  if (!pieces) throw new Error(`${id} has no recipe`);
  const out: PreviewSource = { nodes: [], elements: [], supports: [], shells: [] };
  let next = 1;
  for (const { fragment: f, at } of pieces) for (const T of at) {
    const ids = new Map<number, number>();
    for (const n of f.nodes) {
      const [x, y, z] = applyPoint(T, [n.x, n.y, n.z] as Vec3);
      ids.set(n.id, next);
      out.nodes.push({ id: next++, x, y, z });
    }
    for (const e of f.elements) out.elements.push({ nodeI: ids.get(e.nodeI)!, nodeJ: ids.get(e.nodeJ)! });
    for (const c of [...f.quads, ...f.plates]) out.shells.push(c.nodes.map((k) => ids.get(k)!));
    for (const s of f.supports) out.supports.push({ nodeId: ids.get(s.nodeId)!, type: s.type });
  }
  return out;
}

const cache = new Map<string, ExamplePreview | null>();

/** A recipe's preview, drawn as the committed previews are; null for an id that is not a recipe. */
export function recipePreview(id: string): ExamplePreview | null {
  if (!cache.has(id)) cache.set(id, RECIPES[id] ? buildPreview(recipeSource(id), false) : null);
  return cache.get(id)!;
}
