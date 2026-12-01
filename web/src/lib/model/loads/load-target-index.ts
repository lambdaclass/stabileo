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

const targetId = (l: Load): number => {
  const d = l.data as { nodeId?: number; elementId?: number; quadId?: number };
  return (LOAD_TARGET[l.type] === 'node' ? d.nodeId : LOAD_TARGET[l.type] === 'member' ? d.elementId : d.quadId)!;
};

export interface LoadTargetIndex {
  readonly of: Readonly<Record<LoadTarget, ReadonlyMap<number, readonly Load[]>>>;
  on(target: LoadTarget, ids: Iterable<number>): boolean;
}

export function indexLoadsByTarget(loads: readonly Load[]): LoadTargetIndex {
  const of: Record<LoadTarget, Map<number, Load[]>> = { node: new Map(), member: new Map(), shell: new Map() };
  for (const l of loads) {
    const target = LOAD_TARGET[l.type];
    if (!target) continue;
    const m = of[target], id = targetId(l);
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
