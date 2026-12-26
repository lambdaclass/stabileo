<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import type { Scope, ScopeSpec } from '../../lib/ai/capabilities/choose-scope';

  let { spec, chosen, active, kept = false, repair = false, onChoose, onAskAgain }: {
    spec: ScopeSpec;
    chosen: Scope | null;
    /** The person can still choose. */
    active: boolean;
    /** The choice holds for the rest of the conversation. */
    kept?: boolean;
    /** The ways are to correct what a review found. */
    repair?: boolean;
    onChoose: (s: Scope) => void;
    onAskAgain: () => void;
  } = $props();

  const ways = $derived<Scope[]>(spec.adapt ? ['modify', 'adapt', 'rebuild'] : ['modify', 'rebuild']);
  const keeps = $derived(spec.recommended === 'rebuild' ? 'modify' : spec.recommended);
  const order = $derived(spec.recommended === 'rebuild' ? ways.toReversed() : ways);
</script>

<div class="scope" data-testid="ai-scope-card">
  {#each order as way (way)}
    <button type="button" class="way" class:chosen={chosen === way} class:first={!chosen && way === spec.recommended} disabled={!active} onclick={() => onChoose(way)} data-testid="ai-scope-{way}">
      <span class="name">{t(`${repair ? 'ai.repair.way' : 'ai.scope'}.${way}`)}{#if way === spec.recommended}<span class="recommended">{t('ai.ask.recommended')}</span>{/if}</span>
      <span class="what">{spec[way]}</span>
      {#if way === 'adapt' && spec.affected}<span class="affected" data-testid="ai-scope-affected">{tp('ai.scope.affected', { what: spec.affected })}</span>{/if}
      {#if way === keeps && spec.keep}<span class="keep">{tp('ai.scope.keep', { what: spec.keep })}</span>{/if}
    </button>
  {/each}
  {#if kept && chosen && chosen !== 'rebuild'}
    <p class="hint">{t(chosen === 'adapt' ? 'ai.scope.keptAdapt' : 'ai.scope.kept')} <button type="button" class="link" onclick={onAskAgain} data-testid="ai-scope-ask-again">{t('ai.scope.askAgain')}</button></p>
  {/if}
</div>

<style>
  .scope { align-self: stretch; display: flex; flex-direction: column; gap: 6px; margin-top: 4px; }
  .way { display: flex; flex-direction: column; gap: 3px; padding: 9px 11px; text-align: left; font: inherit; font-size: 0.72rem; line-height: 1.4; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius-lg); background: var(--st-surface-2); color: var(--st-text-2); cursor: pointer; }
  .way:hover:not(:disabled) { background: var(--st-surface-3); }
  .way.first, .way.chosen { border-color: var(--st-interactive); }
  .way:disabled { cursor: default; }
  .way:disabled:not(.chosen) { opacity: 0.5; }
  .name { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-weight: 600; color: var(--st-text); }
  .recommended { font-size: 0.6rem; font-weight: 500; color: var(--st-ok); }
  .affected { color: var(--st-text); }
  .keep { color: var(--st-text-3); }
  .hint { margin: 0; font-size: 0.65rem; color: var(--st-text-3); }
  .link { background: none; border: 0; padding: 0; font: inherit; color: var(--st-interactive); cursor: pointer; }
  .link:hover { text-decoration: underline; }
  @media (max-width: 767px) { .way { font-size: 0.82rem; min-height: 44px; } .hint { font-size: 0.75rem; } .link { min-height: 32px; } }
</style>
