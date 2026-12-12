import type { ModelSnapshot } from '../store/history.svelte';
import { modelToCode } from '../model/code/format';
import { isDefinedLoad } from '../model/loads/floor-definitions';

const SITE = 'https://stabileo.com';

/**
 * The model and how to work on it, for an assistant outside Stabileo (ChatGPT, Claude, Gemini…).
 * Written in English for the assistant; the person only pastes it.
 */
export function assistantBrief(snapshot: ModelSnapshot, request = ''): string {
  const compact = { ...snapshot, loads: snapshot.loads.filter((l) => !isDefinedLoad(l as never)) } as ModelSnapshot;
  return [
    'You are helping an engineer with a structural model built in Stabileo, free and open-source structural analysis software (https://stabileo.com).',
    `The model is below in Stabileo's model code: one line per entity, SI units (m, kN, MPa), Z up. Format: ${SITE}/ai/model-code.md`,
    'To give a model back, either reply with the complete model code (the engineer pastes it in PRO, tab Code),',
    `or give a link: ${SITE}/app/pro#code=t.<the complete model code, URL-encoded>.`,
    'Stabileo calculates it; do not state results you did not take from the app.',
    ...(request.trim() ? ['', `What the engineer wants: ${request.trim()}`] : []),
    '',
    '```stabileo-model',
    modelToCode(compact).trimEnd(),
    '```',
  ].join('\n');
}
