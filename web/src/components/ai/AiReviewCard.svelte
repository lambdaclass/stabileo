<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import { modelStore, uiStore } from '../../lib/store';
  import type { ReviewFinding, ReviewModelResponse } from '../../lib/ai/client';
  import type { SeniorItem } from '../../lib/review/senior-review';
  import { incompleteChecks, underChecks } from '../../lib/ai/review-risk';

  let { review: raw, checks = [], error = '', onRerun, busy = false }: {
    review: ReviewModelResponse | 'running' | null;
    /** The deterministic review's items on hand: the risk shown is never below theirs. */
    checks?: readonly SeniorItem[];
    error?: string;
    onRerun: () => void;
    busy?: boolean;
  } = $props();

  let expanded = $state<number | null>(null);
  // Read again whenever the checks change: a steel sheet read after the AI answered raises it.
  const review = $derived(raw && raw !== 'running' ? underChecks(raw, checks) : raw);
  // What was not evaluated is said apart from the risk: a low risk over an incomplete check is not a verified structure.
  const open = $derived(incompleteChecks(checks));

  const TONE: Record<string, string> = { error: 'danger', critical: 'danger', high: 'danger', warning: 'warn', medium: 'warn', info: 'info', low: 'ok' };
  const tone = (s: string) => TONE[s] ?? 'info';

  function show(finding: ReviewFinding, i: number) {
    expanded = expanded === i ? null : i;
    if (finding.affectedIds.length === 0) return;
    const nodes = new Set<number>(), elements = new Set<number>();
    for (const id of finding.affectedIds) {
      if (modelStore.nodes.has(id)) nodes.add(id);
      if (modelStore.elements.has(id)) elements.add(id);
    }
    uiStore.setSelection(nodes, elements);
  }
</script>

<section class="ai-review" data-testid="ai-review-card">
  <header class="ai-review-head">
    <span class="ai-review-title">{t('ai.reviewAiTitle')}</span>
    {#if review && review !== 'running'}
      <span class="risk tone-{tone(review.riskLevel)}">{t(`ai.risk.${review.riskLevel}`) === `ai.risk.${review.riskLevel}` ? review.riskLevel : t(`ai.risk.${review.riskLevel}`)}</span>
      <button type="button" class="rerun" onclick={onRerun} disabled={busy} title={t('ai.rerunReview')} aria-label={t('ai.rerunReview')}>
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.8h-2.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
    {/if}
  </header>
  {#if review === 'running'}
    <p class="muted"><span class="spinner" aria-hidden="true"></span>{t('ai.reviewing')}</p>
  {:else if error}
    <p class="error">{error}</p>
  {:else if review}
    {#if (review as { raisedFrom?: string }).raisedFrom}
      <p class="raised" data-testid="ai-review-raised">{tp('ai.risk.raisedByChecks', { from: t(`ai.risk.${(review as { raisedFrom?: string }).raisedFrom}`) })}</p>
    {/if}
    {#if open.length}
      <p class="incomplete" data-testid="ai-review-incomplete">{tp('ai.review.incomplete', { n: open.length })}</p>
      <ul class="incomplete-list">{#each open as i (i.key)}<li>{i.title}</li>{/each}</ul>
    {/if}
    <p class="summary">{review.summary}</p>
    {#if review.findings.length > 0}
      <span class="label">{tp('ai.findings', { n: review.findings.length })}</span>
      <ul class="findings">
        {#each review.findings as finding, i (i)}
          <li class="finding" class:open={expanded === i}>
            <button type="button" class="finding-head" aria-expanded={expanded === i} onclick={() => show(finding, i)}>
              <span class="dot tone-{tone(finding.severity)}" aria-hidden="true"></span>
              <span class="finding-title">{finding.title}</span>
              <svg class="chev" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M4.5 3 7.5 6 4.5 9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
            {#if expanded === i}
              <div class="finding-body">
                <p>{finding.explanation}</p>
                {#if finding.recommendation}<p class="rec">{finding.recommendation}</p>{/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="none">{t('ai.noFindings')}</p>
    {/if}
    {#if review.riskyAssumptions.length > 0}
      <details class="more">
        <summary>{t('ai.riskyAssumptions')}</summary>
        <ul>{#each review.riskyAssumptions as a, i (i)}<li>{a}</li>{/each}</ul>
      </details>
    {/if}
    {#if review.reviewOrder.length > 0}
      <details class="more">
        <summary>{t('ai.reviewOrder')}</summary>
        <ol>{#each review.reviewOrder as step, i (i)}<li>{step}</li>{/each}</ol>
      </details>
    {/if}
  {/if}
</section>

<style>
  .ai-review {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius-lg);
    width: 100%;
    box-sizing: border-box;
  }
  .ai-review-head { display: flex; align-items: center; gap: 8px; }
  .ai-review-title { font-size: 0.65rem; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; color: var(--st-text-3); }
  .risk { font-size: 0.62rem; font-weight: 600; padding: 2px 7px; border-radius: 10px; }
  .rerun {
    margin-left: auto;
    width: 26px;
    height: 26px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text-3);
    cursor: pointer;
  }
  .rerun:hover:not(:disabled) { color: var(--st-text); border-color: var(--st-hair-strong); }
  .rerun:disabled { opacity: 0.4; cursor: not-allowed; }
  .summary { margin: 0; font-size: 0.74rem; line-height: 1.5; color: var(--st-text); }
  .label { font-size: 0.62rem; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; color: var(--st-text-3); }
  .findings { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .finding { border: 1px solid var(--st-hair); border-radius: var(--st-radius); }
  .finding.open { border-color: var(--st-hair-strong); }
  .finding-head {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 9px;
    background: none;
    border: 0;
    color: var(--st-text);
    font: inherit;
    font-size: 0.72rem;
    text-align: left;
    cursor: pointer;
  }
  .finding-title { flex: 1; }
  .chev { color: var(--st-text-3); transition: transform 0.15s; }
  .finding.open .chev { transform: rotate(90deg); }
  .finding-body { padding: 0 9px 8px 23px; }
  .finding-body p { margin: 0 0 4px; font-size: 0.7rem; line-height: 1.5; color: var(--st-text-2); }
  .rec { color: var(--st-text) !important; }
  .dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
  .tone-danger { color: var(--st-danger); background: var(--st-danger-bg); }
  .dot.tone-danger { background: var(--st-danger); }
  .tone-warn { color: var(--st-warn); background: var(--st-warn-bg); }
  .dot.tone-warn { background: var(--st-warn); }
  .tone-ok { color: var(--st-ok); background: color-mix(in srgb, var(--st-ok) 12%, transparent); }
  .dot.tone-ok { background: var(--st-ok); }
  .tone-info { color: var(--st-text-2); background: var(--st-surface-3); }
  .dot.tone-info { background: var(--st-text-3); }
  .none { margin: 0; font-size: 0.72rem; color: var(--st-ok); }
  .muted { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 0.72rem; color: var(--st-text-2); }
  .error { margin: 0; font-size: 0.72rem; color: var(--st-danger); }
  .more { font-size: 0.7rem; color: var(--st-text-2); }
  .more summary { cursor: pointer; color: var(--st-text-2); }
  .more ul, .more ol { margin: 4px 0 0; padding-left: 1.1rem; line-height: 1.5; }
  .spinner {
    width: 12px;
    height: 12px;
    border: 2px solid var(--st-hair-strong);
    border-top-color: var(--st-interactive);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  .incomplete { margin: 0; font-size: 0.68rem; color: var(--st-warn); font-weight: 600; }
  .incomplete-list { margin: 0; padding-left: 1.1rem; font-size: 0.66rem; color: var(--st-text-2); }
  .raised { margin: 0; font-size: 0.64rem; color: var(--st-warn); }
  @media (max-width: 767px) {
    .rerun { width: 38px; height: 38px; }
    .finding-head { min-height: 38px; }
    .more summary { padding: 8px 0; }
  }
</style>
