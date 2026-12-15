<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import type { ScenarioId } from './cliffs';
  import { ENGINEER_STRINGS } from './engineer-copy';
  import { TOP_CLIFFS } from './engineer-data';
  import EvidenceBadge from './EvidenceBadge.svelte';
  import { auditLocale } from './i18n';
  import PrintedVsCorrected from './PrintedVsCorrected.svelte';

  let { onOpenDemo }: { onOpenDemo?: (scenarioId: ScenarioId) => void } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const e = $derived(ENGINEER_STRINGS[locale]);
</script>

<ul class="tc-grid" data-testid="top-cliffs-strip">
  {#each TOP_CLIFFS as item (item.id)}
    {@const copy = e.topCliffs[item.id]}
    <li class="tc-card" data-top-cliff={item.id}>
      <div class="tc-head">
        <span class="tc-code">{copy.code} · {copy.clause}</span>
        <EvidenceBadge kind={item.evidence} />
      </div>
      <h3>{copy.headline}</h3>
      <p class="tc-delta">{copy.delta}</p>

      {#if item.hasEquationDiff}
        <PrintedVsCorrected />
      {/if}

      <p class="tc-intent">{copy.intent}</p>

      <details class="tc-calc">
        <summary>{e.checkSheet.calcToggle}</summary>
        <p class="tc-arith">{copy.arithmetic}</p>
      </details>

      {#if item.scenarioId && copy.exploreLabel}
        <button
          type="button"
          class="tc-explore"
          onclick={() => onOpenDemo?.(item.scenarioId!)}
        >
          {copy.exploreLabel} <span aria-hidden="true">↓</span>
        </button>
      {/if}
    </li>
  {/each}
</ul>

<style>
  .tc-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
    gap: 0.9rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .tc-card {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
    padding: 0.95rem 1.05rem;
    border: 1px solid var(--card-hair);
    border-top: 2px solid var(--lp-accent);
    border-radius: 6px;
    background: var(--card);
  }
  .tc-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.35rem;
  }
  .tc-code {
    font: 600 0.75rem/1.35 var(--lp-mono);
    letter-spacing: 0.03em;
    color: var(--fg-2);
  }
  .tc-card h3 {
    margin: 0;
    font-size: 1rem;
    line-height: 1.3;
    color: var(--fg);
  }
  .tc-delta {
    margin: 0;
    font: 700 0.92rem/1.35 var(--lp-mono);
    color: var(--accent-text);
  }
  .tc-intent {
    margin: 0;
    font-size: 0.85rem;
    line-height: 1.45;
    color: var(--fg-2);
  }
  .tc-calc {
    border-top: 1px solid var(--card-hair);
    padding-top: 0.25rem;
  }
  .tc-calc summary {
    display: flex;
    align-items: center;
    min-height: 44px;
    cursor: pointer;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--fg);
  }
  .tc-arith {
    margin: 0 0 0.35rem;
    padding: 0.5rem 0.65rem;
    border-radius: 4px;
    background: var(--st-surface);
    font: 500 0.78rem/1.5 var(--lp-mono);
    color: var(--fg);
  }
  .tc-explore {
    align-self: flex-start;
    margin-top: auto;
    min-height: 44px;
    padding: 0.25rem 0;
    border: 0;
    background: transparent;
    color: var(--fg);
    font: 600 0.86rem/1.3 var(--lp-sans);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
    cursor: pointer;
  }
  .tc-explore:hover {
    color: var(--lp-accent);
  }
  .tc-explore:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
</style>
