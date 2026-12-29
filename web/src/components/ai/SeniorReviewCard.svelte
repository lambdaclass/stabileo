<script lang="ts">
  import { t, tpn } from '../../lib/i18n';
  import { uiStore } from '../../lib/store';
  import type { SeniorItem, SeniorReview } from '../../lib/review/senior-review';

  let { review, changed = false, onReadAi }: {
    review: SeniorReview | 'running';
    /** The model was edited after it. */
    changed?: boolean;
    /** Has the AI read these results too: only where it was not asked yet. */
    onReadAi?: () => void;
  } = $props();

  const ICON: Record<SeniorItem['status'], string> = { fail: '✕', warn: '!', pending: '…', info: 'i', ok: '✓' };
  const items = $derived(review === 'running' ? [] : review.items);
  const count = (s: SeniorItem['status']) => items.filter((i) => i.status === s).length;
  const open = $derived(items.filter((i) => i.status !== 'ok' && i.status !== 'info'));
  const rest = $derived(items.filter((i) => i.status === 'ok' || i.status === 'info'));

  function show(i: SeniorItem) {
    uiStore.setSelection(new Set(i.nodeIds ?? []), new Set(i.elementIds ?? []));
    if (i.plateIds?.length) uiStore.selectPlates(i.plateIds, true);
  }
</script>

{#snippet list(of: SeniorItem[])}
  <ul class="items">
    {#each of as i (i.key)}
      <li class="item s-{i.status}" data-testid="senior-{i.key}">
        <span class="icon" aria-hidden="true">{ICON[i.status]}</span>
        <div class="body">
          <span class="text">{i.title}</span>
          {#if i.detail}<span class="detail">{i.detail}</span>{/if}
          {#if i.why}
            <details class="why"><summary>{t('senior.why')}</summary><p>{i.why}</p></details>
          {/if}
        </div>
        {#if i.elementIds?.length || i.nodeIds?.length || i.plateIds?.length}
          <button type="button" class="link-btn" onclick={() => show(i)}>{t('senior.show')}</button>
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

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
  {#if changed}<p class="changed" data-testid="senior-outdated">{t('ai.review.outdated')}</p>{/if}
  {#if review === 'running'}
    <p class="running"><span class="spinner"></span>{t('senior.running')}</p>
  {:else if items.length === 0}
    <p class="running" data-testid="senior-nothing">{t('senior.nothing')}</p>
  {:else if open.length === 0}
    {@render list(rest)}
  {:else}
    {@render list(open)}
    {#if rest.length}
      <details class="rest" data-testid="senior-rest">
        <summary>{tpn('senior.rest', rest.length)}</summary>
        {@render list(rest)}
      </details>
    {/if}
  {/if}
  {#if onReadAi && review !== 'running'}
    <button type="button" class="link-btn read-ai" onclick={onReadAi} data-testid="ai-read-results">{t('ai.flow.readAi')}</button>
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
  .changed { margin: 0; color: var(--st-text-3); font-size: 0.64rem; line-height: 1.4; }
  .rest > summary { cursor: pointer; color: var(--st-text-2); font-size: 0.66rem; padding: 0.15rem 0; }
  .rest[open] > summary { margin-bottom: 0.3rem; }
  .read-ai { align-self: flex-start; font-size: 0.66rem; }
  @media (pointer: coarse) { .link-btn { min-height: 44px; min-width: 44px; } .item > .link-btn { margin: -6px -4px -6px 0; text-align: right; } }
  @media (max-width: 767px) {
    .why summary, .rest > summary { padding: 6px 0; }
  }
</style>
