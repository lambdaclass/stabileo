<script lang="ts">
  import { t, tpn } from '../../lib/i18n';
  import { proPhoneStage } from '../../lib/pro/phone-stage.svelte';
  import { uiStore } from '../../lib/store/ui.svelte';
  import { failingNow } from '../../lib/store/failing-members.svelte';

  /** What fails in the sheets, by family; each opens its rows that fail. */
  let { foot = false, named = false }: { /** At the foot of a workspace, where it also says that nothing fails. */ foot?: boolean; /** Under a line that already says how many. */ named?: boolean } = $props();
  const now = $derived(failingNow());
  const chips = $derived(now?.chips);
  const stale = $derived(now?.stale ?? false);
  const total = $derived(chips?.reduce((n, c) => n + c.fail, 0) ?? 0);

  function show(open: () => void) {
    open();
    if (!uiStore.isMobile) return;
    proPhoneStage.settle();
    uiStore.rightDrawerOpen = true;
  }
</script>

{#if chips && (total > 0 || foot)}
  <div class="fb" class:foot class:named class:stale role="status" data-testid="failures-bar" data-failing={total} title={stale ? t('rcSheets.stale') : undefined}>
    {#if total === 0}
      <span class="fb-ok">✓ {tpn('rcSheets.countFailing', 0)}</span>
    {:else}
      {#if !named}<strong>✗ {tpn('rcSheets.countFailing', total)}</strong>{/if}
      {#each chips as c (`${c.source}:${c.tab}`)}
        <button type="button" onclick={() => show(c.open)} aria-label={`${t(c.label)}: ${tpn('rcSheets.countFailing', c.fail)}`} data-testid={`failures-${c.source}-${c.tab}`}>{t(c.label)} <b>{c.fail}</b></button>
      {/each}
    {/if}
  </div>
{/if}

<style>
  .fb { display: flex; align-items: center; gap: 6px; min-width: 0; overflow-x: auto; white-space: nowrap; font-size: 0.76rem; color: var(--st-text); }
  .fb.named { flex-wrap: wrap; overflow: visible; margin: 4px 0; }
  .fb.foot { flex: none; padding: 5px 12px; border-top: 1px solid var(--st-hair); background: var(--st-surface); }
  .fb strong { color: var(--st-danger); font-weight: 600; }
  .fb.stale strong { color: var(--st-text-2); }
  .fb-ok { color: var(--st-text-2); }
  .fb button { flex: none; display: inline-flex; gap: 5px; align-items: center; padding: 1px 8px; border: 1px solid transparent; border-radius: var(--st-radius); background: var(--st-danger-bg); color: var(--st-text); font: inherit; cursor: pointer; }
  @media (max-width: 767px) { .fb button { min-height: 36px; padding: 0 12px; } }
  .fb.stale button { background: var(--st-surface-3); }
  .fb button:hover { border-color: var(--st-danger); }
  .fb button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  .fb b { font-family: var(--st-mono); font-variant-numeric: tabular-nums; }
</style>
