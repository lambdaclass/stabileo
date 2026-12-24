<script lang="ts">
  /** At the viewer's foot, with the toasts: the solve the engineer asked for, step by step, and how it ended (`store/solve-progress.svelte.ts`). */
  import { t, tp, i18n } from '../lib/i18n';
  import { solveProgress, secondsLeft, noticesToReview } from '../lib/store/solve-progress.svelte';
  import { meshProgress } from '../lib/store/mesh-progress.svelte';
  import { uiStore } from '../lib/store';
  import { resultsTableView } from '../lib/store/results-table-view.svelte';
  import { OPEN_PANEL_EVENT } from '../lib/tool-keys';
  import { foundationResults, openFootingSheet } from '../lib/store/foundation-results.svelte';
  import { fullScreenWorkspace } from '../lib/store/fullscreen-workspace.svelte';

  const AUTO_CLOSE_MS = 6000;
  const AUTO_CLOSE_WITH_NOTICES_MS = 12000;
  const p = $derived(solveProgress.now);
  let held = $state(false);
  let card = $state<HTMLElement | null>(null);
  $effect(() => { if (!p) held = false; });
  let tick = $state(performance.now());
  $effect.pre(() => { void p; tick = performance.now(); });
  $effect(() => {
    if (!p || p.phase === 'done' || p.phase === 'failed') return;
    const id = setInterval(() => { tick = performance.now(); }, 250);
    return () => clearInterval(id);
  });
  $effect(() => {
    if (!p || p.phase !== 'done' || held) return;
    const ms = p.warnings > 0 || footings ? AUTO_CLOSE_WITH_NOTICES_MS : AUTO_CLOSE_MS;
    // Hidden behind a dialog it has not been read: its time starts again.
    let id = setTimeout(function close() {
      if (card && card.offsetParent === null) id = setTimeout(close, ms);
      else solveProgress.dismiss();
    }, ms);
    return () => clearTimeout(id);
  });
  const secs = (ms: number) => (ms / 1000).toLocaleString(i18n.locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const elapsed = $derived(p ? (p.endedAt ?? tick) - p.startedAt : 0);
  const left = $derived(p ? secondsLeft(p, tick) : null);
  const ended = $derived(!!p && (p.phase === 'done' || p.phase === 'failed'));
  const inPro = $derived(uiStore.analysisMode === 'pro');
  const canDiagnose = $derived(inPro || (uiStore.appMode === 'basico' && !!p && p.warnings > 0));
  const footings = $derived(inPro && p?.phase === 'done' && foundationResults.shown);
  const compact = $derived(fullScreenWorkspace.open);
  const compactLine = $derived(compact && !(p?.phase === 'failed' || (ended && p && p.warnings > 0)));
  const mesh = $derived(meshProgress.now);
  const meshShare = $derived(mesh && mesh.total > 0 ? (mesh.phase === 'planning' ? 0 : 0.5) + 0.5 * Math.min(1, mesh.done / mesh.total) : 0);
  function showFootings() { solveProgress.dismiss(); void openFootingSheet(); }
  function diagnose() {
    fullScreenWorkspace.closeAll();
    if (inPro) uiStore.proActiveTab = 'diagnostics';
    else {
      resultsTableView.tab = 'diagnostics';
      window.dispatchEvent(new CustomEvent(OPEN_PANEL_EVENT, { detail: 'results' }));
    }
    solveProgress.dismiss();
  }
</script>

{#if p}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div bind:this={card} class="spc" class:ok={p.phase === 'done'} class:bad={p.phase === 'failed'} class:compact role="status" aria-live="polite" data-testid="solve-progress" data-phase={p.phase} data-compact={compact}
    onpointerenter={() => (held = true)} onpointerleave={() => (held = false)} onfocusin={() => (held = true)} onfocusout={() => (held = false)}>
    <div class="spc-head">
      <strong>{t(`solveProgress.phase.${p.phase}`)}</strong>
      <span class="spc-time" aria-hidden="true" data-testid="solve-progress-elapsed">{secs(elapsed)} s</span>
      {#if ended}
        <button type="button" class="spc-close" onclick={() => solveProgress.dismiss()} aria-label={t('solveProgress.done')} title={t('solveProgress.done')} data-testid="solve-progress-done">×</button>
      {/if}
    </div>
    {#if compactLine}
      {#if !ended}<progress class:spc-busy={p.total === 0} max={p.total || undefined} value={p.total ? p.done : undefined} aria-label={t(`solveProgress.phase.${p.phase}`)}></progress>{/if}
    {:else if !ended}
      {#if p.phase === 'mesh' && mesh}
        <progress max="1" value={meshShare} aria-label={t(`solveProgress.phase.${p.phase}`)} data-testid="solve-progress-mesh"></progress>
        <span class="spc-sub">{tp(mesh.phase === 'planning' ? 'plates.progressPlanning' : 'plates.progressMeshing', { done: mesh.done, total: mesh.total })}</span>
      {:else if (p.phase === 'shells' || p.phase === 'combine') && p.total > 0}
        <progress max={p.total} value={p.done} aria-label={t(`solveProgress.phase.${p.phase}`)}></progress>
        <span class="spc-sub">{tp(p.phase === 'shells' ? 'solveProgress.cases' : 'solveProgress.combos', { done: p.done, total: p.total })}</span>
      {:else if (p.phase === 'cases' || p.phase === 'combineEach') && p.total > 0}
        <progress max={p.total} value={p.done} aria-label={t(`solveProgress.phase.${p.phase}`)} data-testid={p.phase === 'cases' ? 'solve-progress-cases' : 'solve-progress-combos'}></progress>
        <span class="spc-sub">{tp(p.phase === 'cases' ? 'solveProgress.cases' : 'solveProgress.combos', { done: p.done, total: p.total })}{#if left !== null}<span aria-hidden="true">{` · ${tp('solveProgress.left', { s: secs(left * 1000) })}`}</span>{/if}</span>
        {#if p.phase === 'combineEach'}<span class="spc-sub" data-testid="solve-progress-why">{t('solveProgress.whyEach')}</span>{/if}
      {:else}
        <progress class="spc-busy" aria-label={t(`solveProgress.phase.${p.phase}`)}></progress>
      {/if}
    {:else}
      {#if p.phase === 'failed' && p.error}<p class="spc-error" data-testid="solve-progress-error">{p.error}</p>{/if}
      {#if p.phase === 'done' && p.summary}<p class="spc-sub" data-testid="solve-progress-summary">{p.summary}</p>{/if}
      <div class="spc-foot">
        {#if p.warnings > 0}<p class="spc-sub" data-testid="solve-progress-warnings">{noticesToReview(p.warnings, inPro)}</p>{/if}
        {#if canDiagnose && !p.notStarted && (p.warnings > 0 || p.phase === 'failed')}
          <button type="button" class="spc-btn" onclick={diagnose} data-testid="solve-progress-diagnostics">{t('solveProgress.diagnostics')}</button>
        {/if}
        {#if footings}<button type="button" class="spc-btn" onclick={showFootings} data-testid="solve-progress-footings">{t('fdn.rebar.open')}</button>{/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  /* A finished solve's card must not cover a desktop dialog's buttons. A phone's panels are modal sheets the card stands above. */
  @media (min-width: 641px) {
    :global(body:has([aria-modal="true"]) [data-testid="solve-progress"][data-phase="done"]) { display: none; }
  }
  .spc { pointer-events: auto; display: flex; flex-direction: column; gap: 5px; box-sizing: border-box; padding: 0.55rem 0.75rem; border-radius: var(--st-radius); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-left: 3px solid var(--st-accent); box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4); font-size: 0.8rem; color: var(--st-text); }
  .spc.ok { border-left-color: var(--st-ok); }
  .spc.compact { min-width: 0; padding: 0.35rem 0.7rem; gap: 3px; }
  .spc.bad { border-left-color: var(--st-danger); }
  .spc-head { display: flex; justify-content: space-between; gap: 8px; align-items: center; }
  .spc-head strong { flex: 1; font-weight: 600; }
  .spc-time { font-family: var(--st-mono); font-size: 0.72rem; color: var(--st-text-3); }
  .spc-sub { font-size: 0.72rem; color: var(--st-text-2); margin: 0; }
  .spc-error { font-size: 0.74rem; color: var(--st-danger); margin: 0; line-height: 1.35; }
  progress { width: 100%; height: 6px; appearance: none; border: none; border-radius: 3px; background: var(--st-surface-3); overflow: hidden; }
  progress::-webkit-progress-bar { background: var(--st-surface-3); border-radius: 3px; }
  progress::-webkit-progress-value { background: var(--st-accent); border-radius: 3px; }
  progress::-moz-progress-bar { background: var(--st-accent); border-radius: 3px; }
  .spc-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
  .spc-foot:empty { display: none; }
  .spc-foot .spc-btn { flex: none; margin-left: auto; }
  .spc-btn { font-size: 0.74rem; padding: 3px 10px; border-radius: 4px; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  .spc-btn:hover { background: var(--st-surface-3); }
  .spc-close { flex: none; width: 24px; height: 24px; margin: -4px -6px -4px 0; padding: 0; border: none; background: none; color: var(--st-text-3); font-size: 1.1rem; line-height: 1; cursor: pointer; }
  .spc-close:hover { color: var(--st-text); }
  @media (pointer: coarse) {
    .spc-btn { min-height: 44px; padding: 0 14px; }
    .spc-close { width: 44px; height: 44px; margin: -10px -12px -10px 0; }
  }
</style>
