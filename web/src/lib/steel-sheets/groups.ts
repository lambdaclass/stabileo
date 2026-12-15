/**
 * Design groups of a steel sheet: the members a designer gives one profile. A named group of the
 * model is one; otherwise the members sharing a section, a grade, a role (columns, beams, braces)
 * and, when the caller knows it, a function (a truss's diagonals apart from the bracing crosses).
 */
import type { Element, Node } from '../store/model.svelte';

export type SteelRole = 'column' | 'beam' | 'brace';

export interface SteelGroup {
  key: string;
  role: SteelRole;
  sectionId: number;
  materialId: number;
  /** The model group's name, when the group is one. */
  name?: string;
  elementIds: number[];
}

/** A brace carries axial force only; a column stands more vertical than not; the rest are beams. */
export function steelRole(e: Pick<Element, 'type' | 'behaviour' | 'nodeI' | 'nodeJ'>, nodes: ReadonlyMap<number, Pick<Node, 'x' | 'y' | 'z'>>): SteelRole {
  if (e.type === 'truss' || e.behaviour === 'tensionOnly' || e.behaviour === 'compressionOnly' || e.behaviour === 'cable') return 'brace';
  const a = nodes.get(e.nodeI), b = nodes.get(e.nodeJ);
  if (!a || !b) return 'beam';
  const dz = Math.abs((b.z ?? 0) - (a.z ?? 0));
  return dz > Math.hypot(b.x - a.x, b.y - a.y) ? 'column' : 'beam';
}

export const ROLE_ORDER: readonly SteelRole[] = ['column', 'beam', 'brace'];

/** Groups of the given steel members, columns first, each group's members in id order. */
export function steelGroups(
  ids: Iterable<number>,
  elements: ReadonlyMap<number, Element>,
  nodes: ReadonlyMap<number, Pick<Node, 'x' | 'y' | 'z'>>,
  named: Iterable<{ id: number; name: string; members: { elements?: number[] } }> = [],
  fnOf?: (id: number) => string | undefined,
): SteelGroup[] {
  const groupOf = new Map<number, { id: number; name: string }>();
  for (const g of named) for (const id of g.members.elements ?? []) if (!groupOf.has(id)) groupOf.set(id, { id: g.id, name: g.name });
  const out = new Map<string, SteelGroup>();
  for (const id of ids) {
    const e = elements.get(id);
    if (!e) continue;
    const role = steelRole(e, nodes);
    const g = groupOf.get(id);
    const fn = fnOf?.(id);
    const key = g ? `g${g.id}m${e.materialId}` : `s${e.sectionId}m${e.materialId}${role}${fn && fn !== role ? `:${fn}` : ''}`;
    const group = out.get(key) ?? { key, role, sectionId: e.sectionId, materialId: e.materialId, elementIds: [], ...(g ? { name: g.name } : {}) };
    group.elementIds.push(id);
    out.set(key, group);
  }
  return [...out.values()]
    .map((g) => ({ ...g, elementIds: [...g.elementIds].sort((a, b) => a - b) }))
    .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.sectionId - b.sectionId || a.key.localeCompare(b.key));
}
