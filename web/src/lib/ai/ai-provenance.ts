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

/**
 * The model's provenance once an AI draft is applied: unreviewed until someone marks it so. `over`:
 * where the model came from, when the draft only changed a part of it: what it was drafted with and
 * what it assumed still hold for the rest.
 */
export function aiProvenance(r: AiDraftRecord, over?: ModelProvenance | null): ModelProvenance {
  const was = over?.generatorParams as { request?: string; answer?: Record<string, unknown>; generator?: string } | undefined;
  const params = r.params ?? was?.answer ?? (was?.generator ? was : undefined);
  const before = over?.assumptionsAreKeys ? over.assumptions.map((k) => t(k)) : over?.assumptions ?? [];
  return {
    source: 'ai-assistant',
    fileName: r.assistant,
    importedAtIso: r.atIso,
    status: 'generated-unreviewed',
    assumptions: [...new Set([...before, ...assumptionLines(r.assumptions), ...(r.extraLines ?? [])])],
    layerMappings: over?.layerMappings ?? [],
    generatorParams: { request: [was?.request, r.request].filter(Boolean).join(' · '), ...(params ? { answer: params } : {}) },
  };
}

/** A model opened from a link an assistant outside Stabileo wrote: an unreviewed AI draft whose every choice is the assistant's. */
export function assistantLinkProvenance(snapshot: Record<string, unknown>, atIso: string): ModelProvenance {
  return aiProvenance({ assistant: t('ai.prov.linkAssistant'), request: '', assumptions: snapshotAssumptions(snapshot, ''), atIso });
}
