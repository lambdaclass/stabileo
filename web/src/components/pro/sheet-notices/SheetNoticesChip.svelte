<script lang="ts">
  import { t, tpn } from '../../../lib/i18n';
  import { byTone, sheetNotices, type SheetNotice } from '../../../lib/store/sheet-notices.svelte';

  /** What was closed, one click away for as long as it is true. */
  let { notices }: { notices: readonly SheetNotice[] } = $props();
  const away = $derived.by(() => { const now = new Set(sheetNotices.open(notices).map((n) => n.id)); return byTone(notices.filter((n) => !now.has(n.id))); });
</script>

{#if away.length}
  <button type="button" class="snc tone-{away[0]!.tone}" onclick={() => sheetNotices.reopen(away)} title={t('sheetNotices.reopen')} data-testid="sheet-notices-chip">
    <span class="dot" aria-hidden="true"></span>{tpn('sheetNotices.count', away.length)}
  </button>
{/if}

<style>
  .snc { flex: none; display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px; border: 1px solid var(--st-hair); border-radius: 10px; background: none; color: var(--st-text-2); font: inherit; font-size: 0.7rem; white-space: nowrap; cursor: pointer; }
  .snc:hover { color: var(--st-text); border-color: var(--st-hair-strong); }
  .snc:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--st-info); }
  .tone-warning .dot { background: var(--st-warn); }
  .tone-danger .dot { background: var(--st-danger); }
  @media (max-width: 767px) { .snc { min-height: 36px; } }
</style>
