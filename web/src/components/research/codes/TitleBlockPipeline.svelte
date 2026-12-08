<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import AutoresearchPipeline from './AutoresearchPipeline.svelte';
  import { ENGINEER_STRINGS } from './engineer-copy';
  import { EVIDENCE_TIERS } from './engineer-data';
  import EvidenceBadge from './EvidenceBadge.svelte';
  import { auditLocale } from './i18n';

  const locale = $derived(auditLocale(publicI18n.locale));
  const hw = $derived(ENGINEER_STRINGS[locale].sections.howWeCheck);
  const steps = $derived([
    { id: 'searched', ...hw.steps.searched },
    { id: 'checked', ...hw.steps.checked },
    { id: 'proved', ...hw.steps.proved },
    { id: 'issued', ...hw.steps.issued },
  ]);
  const whyList = $derived([
    { id: 'sheets', ...hw.whyMatters.items.sheets },
    { id: 'software', ...hw.whyMatters.items.software },
    { id: 'committees', ...hw.whyMatters.items.committees },
    { id: 'stabileo', ...hw.whyMatters.items.stabileo },
  ]);
</script>

<div class="tb" data-testid="title-block-pipeline">
  <div class="tb-sheet" role="region" aria-label={hw.sheetTitle}>
    <div class="tb-bar">
      <span class="tb-title">{hw.sheetTitle}</span>
      <span class="tb-code">{hw.sheetCode}</span>
    </div>
    <ol class="tb-grid">
      {#each steps as step (step.id)}
        <li class="tb-cell tb-{step.id}" data-title-step={step.id}>
          <h3>{step.title}</h3>
          <p>{step.text}</p>
          <span class="tb-sub">{step.sub}</span>
        </li>
      {/each}
    </ol>
  </div>

  <div class="tb-contrast" data-testid="ai-hallucination-contrast">
    <h3>{hw.aiContrast.heading}</h3>
    <div class="tb-contrast-grid">
      <div class="tb-box tb-box-warn">
        <p class="tb-box-title">{hw.aiContrast.chatbotTitle}</p>
        <p>{hw.aiContrast.chatbotText}</p>
      </div>
      <div class="tb-box tb-box-ok">
        <p class="tb-box-title">{hw.aiContrast.kernelTitle}</p>
        <p>{hw.aiContrast.kernelText}</p>
      </div>
    </div>
  </div>

  <div class="tb-why">
    <h3>{hw.whyMatters.heading}</h3>
    <ul class="tb-why-grid">
      {#each whyList as item (item.id)}
        <li data-why-item={item.id}>
          <strong>{item.title}</strong>
          <p>{item.text}</p>
        </li>
      {/each}
    </ul>
  </div>

  <div class="tb-evidence" data-testid="evidence-legend">
    <h3>{hw.evidenceHeading}</h3>
    <ul class="tb-ev-list">
      {#each EVIDENCE_TIERS as tier (tier)}
        <li><EvidenceBadge kind={tier} showDetail /></li>
      {/each}
    </ul>
    <p class="tb-intent-note">{hw.evidenceIntentNote}</p>
  </div>

  <details class="tb-hood" data-testid="under-the-hood">
    <summary>{hw.underHoodToggle}</summary>
    <div class="tb-hood-body">
      <ul class="tb-glossary">
        <li>{hw.glossary.z3}</li>
        <li>{hw.glossary.lean}</li>
        <li>{hw.glossary.sorry}</li>
        <li>{hw.glossary.axioms}</li>
      </ul>
      <AutoresearchPipeline />
    </div>
  </details>
</div>

<style>
  .tb {
    display: grid;
    gap: 1.25rem;
    min-width: 0;
  }
  .tb-sheet {
    border: 2px solid var(--fg);
    border-radius: 4px;
    background: var(--card);
    overflow: hidden;
  }
  .tb-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem 1rem;
    padding: 0.5rem 0.9rem;
    border-bottom: 2px solid var(--fg);
    background: var(--st-surface);
    font: 700 0.76rem/1.3 var(--lp-mono);
    letter-spacing: 0.06em;
    color: var(--fg);
  }
  .tb-code {
    color: var(--accent-text);
  }
  .tb-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .tb-cell {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.85rem 0.95rem;
    border-bottom: 1px solid var(--card-hair);
    border-right: 1px solid var(--card-hair);
  }
  .tb-cell h3 {
    margin: 0;
    font: 700 0.9rem/1.3 var(--lp-mono);
    text-transform: uppercase;
    color: var(--fg);
  }
  .tb-proved h3 {
    color: var(--ok);
  }
  .tb-cell p {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.45;
    color: var(--fg-2);
  }
  .tb-sub {
    margin-top: auto;
    padding-top: 0.35rem;
    font: 600 0.75rem/1.3 var(--lp-mono);
    color: var(--accent-text);
  }
  .tb-proved .tb-sub {
    color: var(--ok);
  }
  .tb-contrast,
  .tb-why,
  .tb-evidence {
    display: grid;
    gap: 0.6rem;
  }
  .tb h3 {
    margin: 0;
    font-size: 1.02rem;
    color: var(--fg);
  }
  .tb-contrast-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
    gap: 0.85rem;
  }
  .tb-box {
    padding: 0.9rem 1rem;
    border: 1px solid var(--card-hair);
    border-left: 3px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
  }
  .tb-box-warn {
    border-left-color: var(--lp-accent);
  }
  .tb-box-ok {
    border-left-color: var(--ok);
  }
  .tb-box p {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.48;
    color: var(--fg-2);
  }
  .tb-box .tb-box-title {
    margin-bottom: 0.3rem;
    font-weight: 700;
    color: var(--fg);
  }
  .tb-why-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .tb-why-grid li {
    padding: 0.8rem 0.9rem;
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
    display: grid;
    align-content: start;
    gap: 0.25rem;
  }
  .tb-why-grid strong {
    font-size: 0.92rem;
    color: var(--fg);
  }
  .tb-why-grid p {
    margin: 0;
    font-size: 0.85rem;
    line-height: 1.45;
    color: var(--fg-2);
  }
  .tb-ev-list {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding: 0.85rem 1rem;
    list-style: none;
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
  }
  .tb-intent-note {
    margin: 0;
    padding: 0.6rem 0.85rem;
    border-left: 3px solid var(--dev);
    background: var(--card);
    font-size: 0.86rem;
    line-height: 1.45;
    color: var(--fg);
  }
  .tb-hood {
    border-top: 1px solid var(--card-hair);
    padding-top: 0.35rem;
  }
  .tb-hood summary {
    display: flex;
    align-items: center;
    min-height: 44px;
    cursor: pointer;
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--fg);
  }
  .tb-hood-body {
    display: grid;
    gap: 1rem;
    padding-top: 0.75rem;
  }
  .tb-glossary {
    display: grid;
    gap: 0.45rem;
    margin: 0;
    padding: 0.85rem 1rem 0.85rem 1.6rem;
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
    font-size: 0.86rem;
    line-height: 1.5;
    color: var(--fg-2);
  }
</style>
