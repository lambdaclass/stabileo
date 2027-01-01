import { modelStore } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import { gravityTerms } from '../store/gravity-sum';
import { sumCases } from '../store/case-sum';
import { topologyOf, type GeneratedSpec } from '../ai/capabilities/parametric';
import type { ShedParams } from '../engine/generators/shed';
import type { TrussParams } from '../engine/generators/truss-topology';

export const hasRoof = (spec: GeneratedSpec): boolean => spec.generator === 'shed' || spec.generator === 'truss';

/** The n of L/n in whole numbers, never more than what was computed: 299.6 does not reach a limit of 300. */
export const wholeDivisor = (n: number): number => Math.floor(n * (1 + 1e-9));

/**
 * The gravity cases that can act together: all of them, and of each group of alternatives one at a
 * time. The flat-roof snow that goes with the earthquake is no snow of its own.
 */
function arrangements<T extends { caseId: number }>(terms: readonly T[]): T[][] {
  const caseOf = new Map(modelStore.loadCases.map((c) => [c.id, c]));
  const groups = new Map<string, T[]>(), always: T[] = [];
  for (const t of terms) {
    const { alternatives: g, snowBasis } = caseOf.get(t.caseId)!;
    if (snowBasis === 'flatRoof') continue;
    if (g) groups.set(g, [...(groups.get(g) ?? []), t]);
    else always.push(t);
  }
  return [...groups.values()].reduce<T[][]>((sets, group) => sets.flatMap((s) => group.map((t) => [...s, t])), [always]);
}

/**
 * How far a roof goes down between its bearings under the unfactored gravity loads, as the divisor
 * of its span: every panel point of every frame against the line between the two bearings of its
 * span, at the worst of the cases that exclude each other. A chord's own deflection between two
 * nodes says nothing of its truss's. Null when a case is not solved.
 */
export function roofDeflectionN(spec: GeneratedSpec): number | null {
  const perCase = resultsStore.perCase3D;
  const gravity = gravityTerms(['D', 'L', 'LR', 'S', 'R']);
  if (gravity.refusal || !gravity.terms.length) return null;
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
  const points = nodes.flatMap((n) => {
    const start = Math.floor(n.x / span + 1e-6) * span, share = (n.x - start) / span;
    return share < 1e-6 ? [] : [{ id: n.id, share, a: at(n, start)?.id, b: at(n, start + span)?.id }];
  });
  let worst = 0;
  for (const terms of arrangements(gravity.terms)) {
    const sum = sumCases(terms, perCase);
    if (sum.refusal) return null;
    const uz = new Map(sum.result.displacements.map((d) => [d.nodeId, d.uz]));
    for (const p of points) {
      const w = uz.get(p.id), wa = p.a === undefined ? undefined : uz.get(p.a), wb = p.b === undefined ? undefined : uz.get(p.b);
      if (w === undefined || wa === undefined || wb === undefined) return null;
      worst = Math.max(worst, wa + (wb - wa) * p.share - w);
    }
  }
  return worst > 0 ? wholeDivisor(span / worst) : null;
}
