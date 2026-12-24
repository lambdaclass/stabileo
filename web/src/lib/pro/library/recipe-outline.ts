import { tallyRoles } from '../../engine/generators/member-roles';
import type { GenMember, GenNode, GenSupport, Topology } from '../../engine/generators/truss-topology';
import { applyPoint, type Vec3 } from '../../model/edit/affine';
import { RECIPES } from './recipes';

const cache = new Map<string, Topology | null>();
const NAMES = { contents: '', columnSection: '', dead: '' };

export function recipeOutline(id: string): Topology | null {
  if (cache.has(id)) return cache.get(id)!;
  const pieces = RECIPES[id]?.({ contents: false, names: NAMES, preview: true }) ?? null;
  let out: Topology | null = null;
  if (pieces) {
    const nodes: GenNode[] = [], members: GenMember[] = [], supports: GenSupport[] = [];
    for (const { fragment: f, at } of pieces) for (const T of at) {
      const base = nodes.length, index = new Map(f.nodes.map((n, k) => [n.id, base + k]));
      for (const n of f.nodes) { const [x, y, z] = applyPoint(T, [n.x, n.y, n.z] as Vec3); nodes.push({ i: nodes.length, x, y, z }); }
      const seen = new Set<string>();
      for (const cell of [...f.quads, ...f.plates]) for (let k = 0; k < cell.nodes.length; k++) {
        const a = index.get(cell.nodes[k]!)!, b = index.get(cell.nodes[(k + 1) % cell.nodes.length]!)!, key = a < b ? `${a}:${b}` : `${b}:${a}`;
        if (!seen.has(key)) { seen.add(key); members.push({ a, b, role: 'beam', type: 'frame' }); }
      }
      for (const e of f.elements) members.push({ a: index.get(e.nodeI)!, b: index.get(e.nodeJ)!, role: e.type === 'truss' ? 'bracing' : 'column', type: 'frame' });
      for (const s of f.supports) if (Math.abs(f.nodes.find((n) => n.id === s.nodeId)!.z) < 1e-9) supports.push({ node: index.get(s.nodeId)!, type: 'pinned' });
    }
    out = { nodes, members, supports, counts: tallyRoles(members), totalLengthM: 0, slopePercent: null, assumptions: [] };
  }
  cache.set(id, out);
  return out;
}
