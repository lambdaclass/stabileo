import { modelStore } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import { gravityTerms } from '../store/gravity-sum';
import { sumCases } from '../store/case-sum';
import { topologyOf, type GeneratedSpec } from '../ai/capabilities/parametric';
import type { ShedParams } from '../engine/generators/shed';
import type { TrussParams } from '../engine/generators/truss-topology';

export const hasRoof = (spec: GeneratedSpec): boolean => spec.generator === 'shed' || spec.generator === 'truss';

/**
 * How far a roof goes down between its bearings under the unfactored gravity loads, as the divisor
 * of its span: every panel point of every frame against the line between the two bearings of its
 * span. A chord's own deflection between two nodes says nothing of its truss's. Null when a case
 * is not solved.
 */
export function roofDeflectionN(spec: GeneratedSpec): number | null {
  const perCase = resultsStore.perCase3D;
  const gravity = gravityTerms(['D', 'L', 'LR', 'S', 'R']);
  if (gravity.refusal || !gravity.terms.length) return null;
  const sum = sumCases(gravity.terms, perCase);
  if (sum.refusal) return null;
  const uz = new Map(sum.result.displacements.map((d) => [d.nodeId, d.uz]));
  const shed = spec.generator === 'shed' ? (spec.params as ShedParams) : null;
  const span = (shed ?? (spec.params as TrussParams)).spanM, bearing = shed?.clearHeightM ?? 0;
  const { members } = topologyOf(spec);
  const roof = new Set<number>();
  [...modelStore.elements.values()].sort((a, b) => a.id - b.id).forEach((e, k) => {
    const m = members[k];
    if (m && (m.role === 'chord' || m.role === 'rafter') && !m.ofColumn) roof.add(e.nodeI).add(e.nodeJ);
  });
  const nodes = [...roof].map((id) => ({ ...modelStore.nodes.get(id)!, id })).filter((n) => (n.z ?? 0) > bearing - 1e-3);
  const at = (n: { x: number; y: number }, x: number) => nodes.filter((o) => Math.abs(o.x - x) < 1e-3 && Math.abs(o.y - n.y) < 1e-3).reduce<(typeof nodes)[number] | null>((lo, o) => (!lo || (o.z ?? 0) < (lo.z ?? 0) ? o : lo), null);
  let worst = 0;
  for (const n of nodes) {
    const start = Math.floor(n.x / span + 1e-6) * span, share = (n.x - start) / span;
    if (share < 1e-6) continue;
    const a = at(n, start), b = at(n, start + span), w = uz.get(n.id);
    const wa = a && uz.get(a.id), wb = b && uz.get(b.id);
    if (w === undefined || wa === null || wb === null || wa === undefined || wb === undefined) return null;
    worst = Math.max(worst, wa + (wb - wa) * share - w);
  }
  return worst > 0 ? Math.round(span / worst) : null;
}
