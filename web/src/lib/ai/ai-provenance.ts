import type { ModelProvenance } from '../model/provenance';
import { assumptionLines, type Assumption } from './assumptions';

export interface AiDraftRecord {
  /** Who drafted it, as the person saw it: "Stabileo AI · Claude Opus 5.5". */
  assistant: string;
  /** The person's request, as sent. */
  request: string;
  assumptions: readonly Assumption[];
  /** What the AI answered with, so the draft can be argued with or drafted again. */
  params?: Record<string, unknown>;
  atIso: string;
}

/** The model's provenance once an AI draft is applied: unreviewed until someone marks it so. */
export function aiProvenance(r: AiDraftRecord): ModelProvenance {
  return {
    source: 'ai-assistant',
    fileName: r.assistant,
    importedAtIso: r.atIso,
    status: 'generated-unreviewed',
    assumptions: assumptionLines(r.assumptions),
    layerMappings: [],
    generatorParams: { request: r.request, ...(r.params ? { answer: r.params } : {}) },
  };
}
