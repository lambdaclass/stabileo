import { modelStore } from './model.svelte';

/** The nodes something other than a member or a shell gives a vertical force or a moment about a horizontal axis to: a load applied there, a connector, or a link that carries one. */
export function actedNodes(): Set<number> {
  const out = new Set<number>();
  for (const { type, data } of modelStore.model.loads) {
    if (type !== 'nodal3d' && type !== 'nodal') continue;
    const d = data as { nodeId: number; fz?: number; mx?: number; my?: number };
    if (d.fz || d.mx || d.my) out.add(d.nodeId);
  }
  for (const c of modelStore.model.connectors.values()) { out.add(c.nodeI); out.add(c.nodeJ); }
  for (const c of modelStore.model.constraints) {
    if (c.type === 'diaphragm' && (c.plane ?? 'XY') === 'XY') continue;
    for (const n of c.type === 'linearMPC' ? c.terms.map((x) => x.nodeId) : c.type === 'diaphragm' ? [c.masterNode, ...c.slaveNodes] : [c.masterNode, c.slaveNode]) out.add(n);
  }
  return out;
}
