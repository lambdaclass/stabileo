import { modelStore } from '../store/model.svelte';
import { applyGeneratedModel } from '../store/generator-apply';
import { GRAVITY_SELF_WEIGHT } from '../engine/analysis-settings';
import { buildGenerated, generatedName, topologyOf, type GeneratedSpec } from './capabilities/parametric';
import type { ProvenanceSource } from '../model/provenance';
import { resolveProfile } from '../engine/generators/profile-resolve';
import type { EndConnection } from '../engine/steel/tension-connection';

/**
 * The connections a light welded truss has, declared so the CIRSOC 301 checks can run on a draft:
 * a rolled section joined by all its elements (D.3(1), Ae = Ag), a single angle by one leg with
 * longitudinal welds twice the leg long (D.3(2)(b)), and loaded through that leg as a web member of
 * a planar truss (E.5(a)). Stated on the draft as assumptions, and each member's to change.
 */
export function declareWeldedConnections(): void {
  modelStore.bulkMutate(() => {
    for (const e of [...modelStore.elements.values()]) {
      const sec = modelStore.sections.get(e.sectionId);
      const angle = !!sec && resolveProfile(sec.name)?.family === 'L';
      if (angle) {
        const legMm = Math.round((sec!.h ?? 0.05) * 1000);
        const end: EndConnection = { kind: 'welded', connected: 'legH', weld: 'longitudinal', lengthMm: Math.max(80, Math.round((2 * legMm) / 10) * 10) };
        modelStore.updateElement(e.id, { tensionConnection: { i: end, j: end }, angleCompression: { endCondition: 'e5aLong' } });
      } else {
        const end: EndConnection = { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' };
        modelStore.updateElement(e.id, { tensionConnection: { i: end, j: end } });
      }
    }
  });
}

const SOURCE: Record<string, ProvenanceSource> = { shed: 'generator-shed', truss: 'generator-truss' };

/** How much a purlin may deflect, normal to the roof, under the service loads (L/200). */
export const PURLIN_DEFLECTION_N = 200;

/**
 * A purlin's deflection read normal to the roof, at L/200: across the roof its sag rod holds it,
 * which the analysis does not model, and the deflection there would govern a sag-rodded purlin it
 * does not govern. `roles` is the generator's, in the order the members were created.
 */
function purlinDeflectionRule(roles: readonly string[]): void {
  const ids = [...modelStore.elements.keys()].sort((a, b) => a - b);
  const purlins = ids.filter((_, k) => roles[k] === 'purlin');
  if (!purlins.length) return;
  const rules = modelStore.model.deflectionLimits?.rules ?? [];
  const id = Math.max(0, ...rules.map((r) => r.id)) + 1;
  modelStore.setDeflectionLimits({ rules: [...rules, { id, scope: { kind: 'members', ids: purlins }, n: PURLIN_DEFLECTION_N, direction: 'localZ' }] });
}

/**
 * Replace the model with the generated structure and its roof loads, self-weight in the dead case,
 * in one undo step. Answers the material it was given and the generator's assumptions (i18n keys).
 */
export function placeGenerated(spec: GeneratedSpec, atIso: string): { material: string; assumptionKeys: string[] } {
  const topology = topologyOf(spec);
  const g = buildGenerated(spec, topology, generatedName(spec));
  modelStore.batch(() => {
    applyGeneratedModel(g, { source: SOURCE[spec.generator] ?? 'generator-structure', atIso, params: { generator: spec.generator, ...spec.params } });
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')?.id;
    if (spec.deadLoad !== null && modelStore.analysis?.selfWeight === undefined && dead !== undefined) {
      modelStore.adoptAnalysis({ selfWeight: [{ caseId: dead, ...GRAVITY_SELF_WEIGHT }] });
    }
    declareWeldedConnections();
    purlinDeflectionRule(topology.members.map((m) => m.role));
  });
  return { material: g.json.materials[0]?.name as string ?? '', assumptionKeys: [...g.assumptions] };
}
