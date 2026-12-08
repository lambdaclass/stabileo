import { modelStore } from '../store/model.svelte';
import { applyGeneratedModel } from '../store/generator-apply';
import { GRAVITY_SELF_WEIGHT } from '../engine/analysis-settings';
import { buildGenerated, generatedName, topologyOf, type GeneratedSpec } from './capabilities/parametric';
import type { ProvenanceSource } from '../model/provenance';

const SOURCE: Record<string, ProvenanceSource> = { shed: 'generator-shed', truss: 'generator-truss' };

/**
 * Replace the model with the generated structure and its roof loads, self-weight in the dead case,
 * in one undo step. Answers the material it was given and the generator's assumptions (i18n keys).
 */
export function placeGenerated(spec: GeneratedSpec, atIso: string): { material: string; assumptionKeys: string[] } {
  const g = buildGenerated(spec, topologyOf(spec), generatedName(spec));
  modelStore.batch(() => {
    applyGeneratedModel(g, { source: SOURCE[spec.generator] ?? 'generator-structure', atIso, params: { generator: spec.generator, ...spec.params } });
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')?.id;
    if (spec.deadLoad !== null && modelStore.analysis?.selfWeight === undefined && dead !== undefined) {
      modelStore.adoptAnalysis({ selfWeight: [{ caseId: dead, ...GRAVITY_SELF_WEIGHT }] });
    }
  });
  return { material: g.json.materials[0]?.name as string ?? '', assumptionKeys: [...g.assumptions] };
}
