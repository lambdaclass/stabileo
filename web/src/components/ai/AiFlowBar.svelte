<script lang="ts">
  import { t, tp, tpn } from '../../lib/i18n';
  import type { Step, StepId } from '../../lib/ai/flow/next-step';
  import type { ReviewNow } from '../../lib/ai/flow/review-run';
  import InfoTip from '../InfoTip.svelte';

  let { steps, now = null, working = false, keeps = false, stale = false, solved = true, pending = null, onStep, onContinue, onReviewAgain, onCancel }: {
    steps: Step[];
    /** Where the app's own work on the model is, while it runs. */
    now?: ReviewNow | null;
    /** Work runs that says nothing of how far it is. */
    working?: boolean;
    /** Cut on its way, it keeps what it did so far. */
    keeps?: boolean;
    /** The review asked to be fixed is of the model before the person changed it: which one to start from. */
    stale?: boolean;
    /** There are results to review; without them a review calculates first. */
    solved?: boolean;
    /** A draft waits for its answer. */
    /** `beyond`: the draft changes what was not selected; applying it then is said in the button, and the selection alone is offered beside it. */
    pending?: { applyDisabled: boolean; discardDisabled: boolean; toFix: number; beyond?: boolean; onApply: () => void; onOnlySelection?: () => void; onDiscard: () => void; onFix: () => void } | null;
    onStep: (id: StepId) => void;
    onContinue: () => void;
    onReviewAgain: () => void;
    onCancel?: () => void;
  } = $props();

  const BY_AI: ReadonlySet<StepId> = new Set(['fix-solver', 'fix', 'shrink']);
  const pct = $derived(now?.total ? Math.min(100, Math.round((100 * now.done) / now.total)) : null);

  function label(s: Step): string {
    if (s.id === 'fix-solver') return tpn('ai.flow.fixSolver', s.n ?? 1);
    if (s.id === 'fix') return tpn('ai.flow.fix', s.n ?? 1);
    if (s.id === 'review') return t(solved ? 'ai.chip.review' : 'ai.chip.solveReview');
    return t(`ai.flow.${s.id}`);
  }
  const TESTID: Record<StepId, string> = { 'fix-solver': 'ai-fix-solver', review: 'ai-review-now', fix: 'ai-fix-review', lighten: 'ai-lighten', shrink: 'ai-shrink', 'review-again': 'ai-review-now' };
</script>

{#if pending && !now}
  <div class="bar" data-testid="ai-draft-actions">
    {#if pending.beyond}
      {#if pending.onOnlySelection}
        <button type="button" class="step primary" onclick={pending.onOnlySelection} disabled={pending.applyDisabled} data-testid="ai-only-selection-apply">{t('ai.foot.onlySelection')}</button>
      {/if}
      <button type="button" class="step" onclick={pending.onApply} disabled={pending.applyDisabled} data-testid="ai-apply-beyond">{t('ai.flow.applyBeyond')}</button>
    {:else}
      <button type="button" class="step primary" onclick={pending.onApply} disabled={pending.applyDisabled} data-testid="ai-apply">{t('pro.apply')}</button>
    {/if}
    {#if pending.toFix > 0}
      <button type="button" class="step" onclick={pending.onFix} disabled={pending.discardDisabled} data-testid="ai-draft-ask-fix">{tpn('ai.flow.fix', pending.toFix)}</button>
    {/if}
    <button type="button" class="step" onclick={pending.onDiscard} disabled={pending.discardDisabled} data-testid="ai-discard">{t('ai.draft.discard')}</button>
  </div>
{:else if now || working}
  <div class="run" role="status" data-testid="ai-flow-run">
    <div class="line">
      <span class="spinner" aria-hidden="true"></span>
      <span class="said">
        {now ? tp(`ai.flow.stage.${now.stage}`, { done: now.done, total: now.total }) : t('ai.reviewing')}
        {#if now?.total}<span class="n">{now.done} / {now.total}</span>{/if}
        {#if now?.secondsLeft}<span class="n">{tp('ai.flow.left', { s: Math.max(1, Math.round(now.secondsLeft)) })}</span>{/if}
      </span>
      {#if onCancel}<button type="button" class="cut" onclick={onCancel} data-testid="ai-flow-cancel">{t(keeps && now && now.stage !== 'solving' ? 'ai.flow.finish' : 'app.cancel')}</button>{/if}
    </div>
    <div class="track" class:unknown={pct === null}><div class="fill" style:width={pct === null ? null : `${pct}%`}></div></div>
  </div>
{:else if stale}
  <div class="stale" role="alertdialog" aria-label={t('ai.flow.stale')} data-testid="ai-stale">
    <p>{t('ai.flow.stale')}</p>
    <div class="bar">
      <button type="button" class="step primary" onclick={onContinue} data-testid="ai-stale-continue">{t('ai.flow.continue')}</button>
      <button type="button" class="step" onclick={onReviewAgain} data-testid="ai-stale-review">{t('ai.flow.review-again')}</button>
    </div>
  </div>
{:else if steps.length}
  <div class="bar" data-testid="ai-next-actions">
    {#each steps as s (s.id)}
      <button type="button" class="step" class:primary={s.primary} onclick={() => onStep(s.id)} data-testid={TESTID[s.id]}>{label(s)}</button>
    {/each}
    <InfoTip class="cost" testid="ai-flow-cost">
      {#if steps.some((s) => !BY_AI.has(s.id))}<p>{t('ai.flow.free')}</p>{/if}
      {#if steps.some((s) => BY_AI.has(s.id))}<p>{t('ai.flow.usesAi')}</p>{/if}
    </InfoTip>
  </div>
{/if}

<style>
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0 0 8px; }
  .step { flex: 1 1 auto; min-height: 32px; padding: 6px 12px; font: inherit; font-size: 0.72rem; line-height: 1.3; border-radius: var(--st-radius-lg); border: 1px solid var(--st-hair-strong); background: none; color: var(--st-text); cursor: pointer; }
  .step:not(.primary):hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .step.primary { font-weight: 600; border-color: var(--st-accent-fill); background: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .step.primary:hover:not(:disabled) { background: var(--st-accent-fill-hover); }
  .step:disabled { opacity: 0.55; cursor: default; }
  .run { margin: 0 0 8px; padding: 8px 10px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius-lg); background: var(--st-surface-2); font-size: 0.7rem; color: var(--st-text-2); }
  .line { display: flex; align-items: center; gap: 8px; }
  .said { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; gap: 2px 8px; }
  .n { color: var(--st-text-3); font-variant-numeric: tabular-nums; }
  .spinner { flex: none; width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--st-hair-strong); border-top-color: var(--st-info); animation: spin 0.8s linear infinite; }
  .cut { flex: none; background: none; border: 0; padding: 2px 0; font: inherit; color: var(--st-interactive); cursor: pointer; }
  .cut:hover { text-decoration: underline; }
  .track { margin-top: 6px; height: 3px; border-radius: 2px; background: var(--st-hair); overflow: hidden; }
  .fill { height: 100%; background: var(--st-info); transition: width 0.2s linear; }
  .track.unknown .fill { width: 30%; animation: slide 1.4s ease-in-out infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes slide { from { transform: translateX(-100%); } to { transform: translateX(340%); } }
  .stale { margin: 0 0 8px; padding: 8px 10px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius-lg); background: var(--st-surface-2); }
  .stale p { margin: 0 0 8px; font-size: 0.72rem; line-height: 1.45; color: var(--st-text); }
  .stale .bar { margin: 0; }
  @media (prefers-reduced-motion: reduce) { .spinner, .track.unknown .fill { animation: none; } }
  @media (pointer: coarse), (max-width: 767px) { .step, .cut { min-height: 44px; font-size: 0.8rem; } .run, .stale p { font-size: 0.8rem; } }
</style>
