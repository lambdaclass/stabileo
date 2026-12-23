import { modelStore } from '../store';
import type { ExchangeModel } from './exchange';
import type { InteropLink } from './link';

/**
 * The source's rigid floors, mass source and stories, put on the model through the document's
 * link. A rigid floor whose nodes are all the document's belongs to it, so a later read replaces it.
 */
export function installStructure(x: ExchangeModel, link: Pick<InteropLink, 'nodes' | 'cases'>): { diaphragms: number } {
  const own = new Set(Object.values(link.nodes));
  const theirs = (c: (typeof modelStore.constraints)[number]) => c.type === 'diaphragm' && [c.masterNode, ...c.slaveNodes].every((n) => own.has(n));
  for (let k = modelStore.constraints.length - 1; k >= 0; k--) if (theirs(modelStore.constraints[k]!)) modelStore.removeConstraint(k);
  let diaphragms = 0;
  for (const d of x.diaphragms ?? []) {
    const ns = d.nodes.map((n) => link.nodes[n]).filter((n): n is number => n !== undefined);
    if (ns.length < 2) continue;
    modelStore.addConstraint({ type: 'diaphragm', masterNode: ns[0]!, slaveNodes: ns.slice(1) });
    diaphragms++;
  }
  if (x.mass) {
    const factors = x.mass.cases.flatMap((c) => (link.cases[c.case] !== undefined && c.factor > 0 ? [{ caseId: link.cases[c.case]!, factor: c.factor }] : []));
    modelStore.setMassSource(factors.length ? { kind: 'custom', factors } : null);
  }
  if (x.levels?.length) {
    modelStore.setGrid({ axes: modelStore.grid?.axes ?? [], levels: x.levels.map((l, k) => ({ id: `L${k + 1}`, name: l.name, z: l.z })) });
  }
  return { diaphragms };
}
