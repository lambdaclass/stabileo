<script lang="ts">
  import { t } from '../../lib/i18n';
  import { uiStore } from '../../lib/store';
  import type { SeniorItem, SeniorReview } from '../../lib/review/senior-review';

  let {
    review,
    onAskFix,
    onSize,
    onVerify,
    onCancel,
    sizing = false,
    running = false,
    pro = false,
    blocked = false,
    progress = '',
  }: {
    review: SeniorReview | 'running';
    /** Sends the items that call for a change to the AI. */
    onAskFix?: () => void;
    /** Corrects the failing profiles with the steel sheet, round after round. */
    onSize?: () => void;
    /** Checks every steel member with the steel sheet: on request, as it reads every combination. */
    onVerify?: () => void;
    /** Stops the steel sheet's run at its next slice. */
    onCancel?: () => void;
    sizing?: boolean;
    /** This card's steel run is the one going on. */
    running?: boolean;
    /** The steel can be checked to a code here. */
    pro?: boolean;
    /** The actions wait: a draft is still to be applied or discarded. */
    blocked?: boolean;
    /** Where the sizing is, while it runs. */
    progress?: string;
  } = $props();

  const ICON: Record<SeniorItem['status'], string> = { fail: '✕', warn: '!', pending: '…', info: 'i', ok: '✓' };
  const items = $derived(review === 'running' ? [] : review.items);
  const count = (s: SeniorItem['status']) => items.filter((i) => i.status === s).length;
  const actionable = $derived(items.some((i) => (i.status === 'fail' || i.status === 'warn') && !i.key.startsWith('steel-')));
  const steelChecked = $derived(review !== 'running' && !!review.steelChecked);
  const steelFails = $derived(items.some((i) => (i.key.startsWith('steel-') && i.status === 'fail') || i.key === 'steel-unsized'));

  function show(i: SeniorItem) {
    uiStore.setSelection(new Set(i.nodeIds ?? []), new Set(i.elementIds ?? []));
  }
</script>

<div class="senior" data-testid="ai-senior-review">
  <div class="head">
    <span class="title">{t('senior.title')}</span>
    {#if review !== 'running'}
      <span class="counts">
        {#each ['fail', 'warn', 'pending', 'ok'] as const as s (s)}
          {#if count(s)}<span class="count c-{s}">{ICON[s]} {count(s)}</span>{/if}
        {/each}
      </span>
    {/if}
  </div>
  {#if review === 'running'}
    <p class="running"><span class="spinner"></span>{t('senior.running')}</p>
  {:else if items.length === 0}
    <p class="running" data-testid="senior-nothing">{t('senior.nothing')}</p>
  {:else}
    <ul class="items">
      {#each items as i (i.key)}
        <li class="item s-{i.status}" data-testid="senior-{i.key}">
          <span class="icon" aria-hidden="true">{ICON[i.status]}</span>
          <div class="body">
            <span class="text">{i.title}</span>
            {#if i.detail}<span class="detail">{i.detail}</span>{/if}
            {#if i.why}
              <details class="why"><summary>{t('senior.why')}</summary><p>{i.why}</p></details>
            {/if}
          </div>
          {#if i.elementIds?.length || i.nodeIds?.length}
            <button type="button" class="link-btn" onclick={() => show(i)}>{t('senior.show')}</button>
          {/if}
        </li>
      {/each}
    </ul>
    {#if pro && onVerify && !steelChecked && !running}
      <div class="steel-ask" data-testid="senior-steel-unchecked">
        <span>{t('ai.steel.unchecked')}</span>
        <button type="button" class="secondary" disabled={sizing || blocked} onclick={onVerify} data-testid="senior-verify">{t('ai.steel.verify')}</button>
      </div>
    {/if}
    {#if (steelFails && onSize && !running) || (actionable && onAskFix && !running)}
      <div class="actions">
        {#if steelFails && onSize}
          <button type="button" class="primary" disabled={sizing || blocked} onclick={onSize} data-testid="senior-size">{t('ai.steel.correct')}</button>
        {/if}
        {#if actionable && onAskFix}
          <button type="button" class="secondary" disabled={sizing || blocked} onclick={onAskFix} data-testid="senior-ask-fix">{t('senior.askFix')}</button>
        {/if}
      </div>
    {/if}
    {#if running}
      <div class="progress" data-testid="senior-size-progress" role="status">
        <span class="spinner"></span><span class="ptext">{progress}</span>
        {#if onCancel}<button type="button" class="link-btn" onclick={onCancel} data-testid="senior-steel-cancel">{t('ai.steel.cancel')}</button>{/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .senior { align-self: stretch; display: flex; flex-direction: column; gap: 0.45rem; margin-top: 0.35rem; padding: 0.55rem 0.65rem; border: 1px solid var(--st-hair-strong); border-radius: 6px; background: var(--st-surface-2); font-size: 0.7rem; color: var(--st-text); }
  .head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; }
  .title { font-size: 0.6rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--st-text-3); }
  .counts { display: inline-flex; gap: 0.4rem; font-size: 0.62rem; font-variant-numeric: tabular-nums; }
  .count.c-fail { color: var(--st-danger); }
  .count.c-warn { color: var(--st-warn); }
  .count.c-pending { color: var(--st-text-3); }
  .count.c-ok { color: var(--st-ok); }
  .running { margin: 0; display: flex; align-items: center; gap: 0.45rem; color: var(--st-text-2); }
  .spinner { width: 11px; height: 11px; border-radius: 50%; border: 2px solid var(--st-hair-strong); border-top-color: var(--st-interactive); animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .items { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.3rem; }
  .item { display: grid; grid-template-columns: 16px 1fr auto; gap: 0.45rem; align-items: start; padding: 0.3rem 0.4rem; border-radius: 5px; }
  .item.s-fail { background: var(--st-danger-bg); }
  .item.s-warn { background: var(--st-warn-bg); }
  .icon { width: 15px; height: 15px; margin-top: 1px; display: inline-grid; place-items: center; border-radius: 50%; border: 1px solid currentColor; font-size: 0.55rem; font-weight: 700; color: var(--st-text-3); }
  .s-fail .icon, .s-fail .text { color: var(--st-danger); }
  .s-warn .icon, .s-warn .text { color: var(--st-warn); }
  .s-ok .icon { color: var(--st-ok); }
  .body { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
  .text { line-height: 1.4; }
  .s-ok .text, .s-info .text, .s-pending .text { color: var(--st-text-2); }
  .detail { color: var(--st-text-3); font-size: 0.64rem; line-height: 1.4; }
  .why summary { cursor: pointer; color: var(--st-interactive); font-size: 0.62rem; list-style: none; }
  .why summary::-webkit-details-marker { display: none; }
  .why p { margin: 0.2rem 0 0; color: var(--st-text-2); font-size: 0.64rem; line-height: 1.45; }
  .link-btn { background: none; border: none; padding: 0; font: inherit; color: var(--st-interactive); cursor: pointer; }
  .link-btn:hover { text-decoration: underline; }
  .actions { display: flex; gap: 0.5rem; }
  .progress { margin: 0; display: flex; align-items: center; gap: 0.45rem; color: var(--st-text-2); font-size: 0.64rem; font-variant-numeric: tabular-nums; }
  .ptext { flex: 1; }
  .steel-ask { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.35rem 0.45rem; border: 1px dashed var(--st-hair-strong); border-radius: 5px; color: var(--st-text-2); }
  .primary { flex: 1.3; padding: 0.35rem 0.6rem; font: inherit; font-weight: 600; border-radius: 5px; border: 1px solid var(--st-accent-fill); background: var(--st-accent-fill); color: var(--st-text-on-accent); cursor: pointer; min-height: 30px; }
  .primary:hover:not(:disabled) { background: var(--st-accent-fill-hover); }
  .secondary { flex: 1; padding: 0.35rem 0.6rem; font: inherit; border-radius: 5px; border: 1px solid var(--st-hair-strong); background: none; color: var(--st-text-2); cursor: pointer; min-height: 30px; }
  .secondary:hover:not(:disabled) { color: var(--st-text); border-color: var(--st-text-3); }
  button:disabled { opacity: 0.55; cursor: default; }
  @media (pointer: coarse) { .primary, .secondary, .link-btn { min-height: 44px; } }
  @media (max-width: 767px) {
    .item { grid-template-columns: 16px 1fr; }
    .item > .link-btn { grid-column: 2; justify-self: start; }
    .why summary { padding: 6px 0; }
  }
</style>
