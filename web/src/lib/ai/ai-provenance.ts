import type { ModelProvenance } from '../model/provenance';
import { t } from '../i18n';
import { assumptionLines, snapshotAssumptions, type Assumption } from './assumptions';

export interface AiDraftRecord {
  /** Who drafted it, as the person saw it: "Stabileo AI · Claude Opus 5.5". */
  assistant: string;
  /** The person's request, as sent. */
  request: string;
  assumptions: readonly Assumption[];
  /** What the AI answered with, so the draft can be argued with or drafted again. */
  params?: Record<string, unknown>;
  /** What the generator it used assumed, in words. */
  extraLines?: readonly string[];
  atIso: string;
}

/** The model's provenance once an AI draft is applied: unreviewed until someone marks it so. */
export function aiProvenance(r: AiDraftRecord): ModelProvenance {
  return {
    source: 'ai-assistant',
    fileName: r.assistant,
    importedAtIso: r.atIso,
    status: 'generated-unreviewed',
    assumptions: [...assumptionLines(r.assumptions), ...(r.extraLines ?? [])],
    layerMappings: [],
    generatorParams: { request: r.request, ...(r.params ? { answer: r.params } : {}) },
  };
}

/** A model opened from a link an assistant outside Stabileo wrote: an unreviewed AI draft whose every choice is the assistant's. */
export function assistantLinkProvenance(snapshot: Record<string, unknown>, atIso: string): ModelProvenance {
  return aiProvenance({ assistant: t('ai.prov.linkAssistant'), request: '', assumptions: snapshotAssumptions(snapshot, ''), atIso });
}
