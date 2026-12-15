import type { Load } from '../../store/model.svelte';

export type LoadTarget = 'node' | 'member' | 'shell';

/**
 * What each type of load stands on, by the number it carries: a node (`nodeId`), a member
 * (`elementId`) or a shell (`quadId`, a plate's with `on: 'plate'`). One table for whatever
 * deletes, renumbers or checks what a load names, so a new type of load says here where it sits.
 * Each delete kept its own list, and the lists written before tendons and imposed displacements
 * left those on a number the next member or node drawn would take.
 */
export const LOAD_TARGET: Record<Load['type'], LoadTarget> = {
  nodal: 'node', nodal3d: 'node', displacement3d: 'node',
  distributed: 'member', pointOnElement: 'member', thermal: 'member',
  distributed3d: 'member', pointOnElement3d: 'member', prestress3d: 'member',
  surface3d: 'shell', thermalQuad3d: 'shell',
};

/** Where a load stands in the index: a shell load's number is a quad's, or a plate's with `on: 'plate'`, and the two count separately. */
export type IndexedTarget = 'node' | 'member' | 'quad' | 'plate';

const placeOf = (l: Load): [IndexedTarget, number] | undefined => {
  const d = l.data as { nodeId?: number; elementId?: number; quadId?: number; on?: unknown };
  if (!Object.hasOwn(LOAD_TARGET, l.type)) return undefined;
  switch (LOAD_TARGET[l.type]) {
    case 'node': return ['node', d.nodeId!];
    case 'member': return ['member', d.elementId!];
    case 'shell': return [d.on === 'plate' ? 'plate' : 'quad', d.quadId!];
  }
};

export interface LoadTargetIndex {
  readonly of: Readonly<Record<IndexedTarget, ReadonlyMap<number, readonly Load[]>>>;
  on(target: IndexedTarget, ids: Iterable<number>): boolean;
}

export function indexLoadsByTarget(loads: readonly Load[]): LoadTargetIndex {
  const of: Record<IndexedTarget, Map<number, Load[]>> = { node: new Map(), member: new Map(), quad: new Map(), plate: new Map() };
  for (const l of loads) {
    const place = placeOf(l);
    if (!place) continue;
    const [target, id] = place, m = of[target];
    (m.get(id) ?? m.set(id, []).get(id)!).push(l);
  }
  return {
    of,
    on(target, ids) {
      const m = of[target];
      if (!m.size) return false;
      for (const id of ids) if (m.has(id)) return true;
      return false;
    },
  };
}
