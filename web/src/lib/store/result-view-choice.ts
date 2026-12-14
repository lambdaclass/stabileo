import { resultsStore } from './results.svelte';

export interface EnvelopeOption {
  name: string | null;
  available: boolean;
}

export interface PrimaryViewChoice {
  value: string;
  envelope: EnvelopeOption | null;
}

export function primaryViewChoice(is3D: boolean): PrimaryViewChoice {
  const view = resultsStore.activeView;
  const available = is3D ? resultsStore.fullEnvelope3D !== null : resultsStore.fullEnvelope !== null;
  const envelope = view === 'envelope' || available
    ? { name: (is3D && resultsStore.viewedEnvelopeName) || null, available }
    : null;
  const value = view === 'envelope' ? 'envelope'
    : view === 'single' && resultsStore.activeCaseId !== null ? `case_${resultsStore.activeCaseId}`
    : view === 'combo' ? `combo_${resultsStore.activeComboId ?? ''}`
    : 'single';
  return { value, envelope };
}
