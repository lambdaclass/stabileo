import { modelStore } from './model.svelte';

/** The nodes something other than a member or a shell gives a moment to: a moment applied there, or a link that carries one. A diaphragm gives none about a horizontal axis. */
export function momentNodes(): Set<number> {
  const out = new Set<number>();
  for (const { type, data } of modelStore.model.loads) {
    if (type !== 'nodal3d' && type !== 'nodal') continue;
    const d = data as { nodeId: number; mx?: number; my?: number };
    if (d.mx || d.my) out.add(d.nodeId);
  }
  for (const c of modelStore.model.constraints) {
    if (c.type === 'diaphragm') continue;
    for (const n of c.type === 'linearMPC' ? c.terms.map((x) => x.nodeId) : [c.masterNode, c.slaveNode]) out.add(n);
  }
  return out;
}
