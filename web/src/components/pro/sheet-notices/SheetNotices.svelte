<script lang="ts">
  import { t, tpn } from '../../../lib/i18n';
  import { sheetNotices, type SheetNotice } from '../../../lib/store/sheet-notices.svelte';
  import SheetNoticeRow from './SheetNoticeRow.svelte';

  /** One line over the sheets however many the notices are, the most serious first; the rest behind it. */
  let { notices }: { notices: readonly SheetNotice[] } = $props();
  const now = $derived(sheetNotices.open(notices));
  const first = $derived(now[0]);
  let open = $state(false);
  const more = $derived(now.length > 1 || !!first?.lines?.length || !!first?.note);
  $effect(() => { if (!more) open = false; });
</script>

{#if first}
  <section class="sn tone-{first.tone}" role="status" aria-label={t('sheetNotices.title')} data-testid="sheet-notices" data-notices={now.map((n) => n.id).join(' ')}>
    <div class="line">
      <span class="dot" aria-hidden="true"></span>
      <span class="text" data-testid="sheet-notices-text">{open && now.length > 1 ? tpn('sheetNotices.count', now.length) : first.text}</span>
      {#if first.action && !open}<button type="button" class="act" onclick={first.action.run} data-testid="{first.action.id}">{first.action.label}</button>{/if}
      {#if more}<button type="button" class="more" aria-expanded={open} onclick={() => (open = !open)} data-testid="sheet-notices-more">{t(open ? 'containment.less' : 'containment.more')}{!open && now.length > 1 ? ` (${now.length})` : ''}</button>{/if}
      <button type="button" class="x" onclick={() => { sheetNotices.close(now); open = false; }} aria-label={t('toast.dismiss')} title={t('sheetNotices.closeHint')} data-testid="sheet-notices-close">×</button>
    </div>
    {#if open}
      <ul>
        {#each now as n (n.id)}<SheetNoticeRow notice={n} headed={now.length > 1} onclose={now.length > 1 ? () => sheetNotices.close([n]) : undefined} />{/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  .sn { margin: 0; min-width: 0; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); font-size: 0.72rem; line-height: 1.4; }
  .line { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 28px; padding: 0 2px 0 8px; }
  .dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--st-info); }
  .tone-warning .dot { background: var(--st-warn); }
  .tone-danger .dot { background: var(--st-danger); }
  .text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  button { flex: none; font: inherit; color: var(--st-text-2); background: none; border: none; border-radius: 3px; cursor: pointer; white-space: nowrap; }
  .act { min-width: 0; flex: 0 1 auto; overflow: hidden; text-overflow: ellipsis; padding: 2px 8px; border: 1px solid var(--st-hair-strong); color: var(--st-text); }
  .more { padding: 2px 6px; }
  .x { width: 24px; height: 24px; font-size: 1rem; line-height: 1; }
  button:hover { color: var(--st-text); background: var(--st-surface-3); }
  button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  ul { list-style: none; margin: 0; padding: 0; max-height: min(50vh, 22rem); overflow: auto; border-top: 1px solid var(--st-hair); }
  @media (max-width: 767px) {
    .line { min-height: 44px; }
    .act, .more { min-height: 40px; }
    .x { width: 40px; height: 40px; }
  }
</style>
