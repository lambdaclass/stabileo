<script lang="ts">
  import { t, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import type { ComboTable } from '../../../lib/rc-sheets/types';

  let { table, selected = null, onpick }: { table: ComboTable; selected?: number | null; /** The rows choose the combination a diagram shows. */ onpick?: (at: number) => void } = $props();
  const FILTER_FROM = 8;
  let byRatio = $state(false);
  let wanted = $state('');
  let failing = $state(false);
  const fails = $derived(table.rows.filter((r) => !r.ok).length);
  const rows = $derived.by(() => {
    const q = wanted.trim().toLocaleLowerCase(i18n.locale);
    const list = table.rows.map((r, at) => ({ ...r, at })).filter((r) => !(failing && fails && r.ok) && (!q || r.combo.toLocaleLowerCase(i18n.locale).includes(q)));
    return byRatio ? list.sort((a, b) => (b.ratio === a.ratio ? a.at - b.at : b.ratio - a.ratio)) : list;
  });
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const head = (h: string) => (h.startsWith('rcSheets.') ? t(h) : h);
</script>

{#if table.rows.length}
  {#if table.rows.length > FILTER_FROM}<input class="q" type="search" bind:value={wanted} placeholder={t('rcSheets.pm.search')} aria-label={t('rcSheets.pm.search')} data-testid="rc-combos-filter" />{/if}
  {#if fails && fails < table.rows.length}<label class="only"><input type="checkbox" bind:checked={failing} data-testid="rc-combos-failing" /> {t('rcSheets.combo.failing')} ({fails})</label>{/if}
  <table class="rck" data-testid="rc-combos">
    <thead>
      <tr><th>{t('rcSheets.combo.name')}</th>{#each table.headers as h (h)}<th class="n">{head(h)}</th>{/each}<th class="n" aria-sort={byRatio ? 'descending' : 'none'}><button type="button" class="sort" onclick={() => (byRatio = !byRatio)} data-testid="rc-combos-sort">{t('rcSheets.col.ratio')}{byRatio ? ' ↓' : ''}</button></th><th></th></tr>
    </thead>
    <tbody>
      {#each rows as r (r.at)}
        <tr class:bad={!r.ok} class:on={selected === r.at} data-at={r.at}>
          <td>{#if onpick && r.state}<button type="button" class="pick" aria-pressed={selected === r.at} onclick={() => onpick(r.at)}>{r.combo}</button>{:else}{r.combo}{/if}</td>
          {#each r.values as v, i (i)}<td class="n">{v}</td>{/each}
          <td class="n">{fmt(r.ratio, 2)}</td>
          <td class="st">{r.ok ? '✓' : '✗'}</td>
        </tr>
      {/each}
    </tbody>
  </table>
{/if}

<style>
  .rck { width: 100%; border-collapse: collapse; font-size: 0.72rem; margin-bottom: 8px; }
  th { text-align: left; font-weight: 600; color: var(--st-text-2); padding: 3px 6px; border-bottom: 1px solid var(--st-hair); background: var(--st-surface-2); }
  td { padding: 2px 6px; border-bottom: 1px solid var(--st-hair); color: var(--st-text); }
  .n { font-family: var(--st-mono); text-align: right; white-space: nowrap; }
  .st { width: 1.4em; text-align: center; font-weight: 700; color: var(--st-ok); }
  .q { font-size: 0.72rem; margin: 0 0 4px; padding: 3px 6px; width: min(100%, 18rem); background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair); border-radius: 4px; }
  .only { display: inline-flex; align-items: center; gap: 4px; margin: 0 0 4px 8px; font-size: 0.72rem; color: var(--st-text-2); }
  .sort, .pick { font: inherit; color: inherit; background: none; border: none; padding: 0; cursor: pointer; text-align: inherit; }
  .pick { width: 100%; }
  .sort:hover, .pick:hover { text-decoration: underline; }
  tr.on td { background: var(--st-selected-bg); }
  tr.bad td, tr.bad .st { color: var(--st-danger); }
</style>
