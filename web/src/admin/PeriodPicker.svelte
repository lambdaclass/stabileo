<script lang="ts">
  import { untrack } from 'svelte';
  import { t, tp } from '../lib/i18n';
  import { FIRST_DAY, type MetricsPeriod } from './admin-insights.svelte';

  let { value, onchange, allowAll = true }: { value: MetricsPeriod; onchange: (next: MetricsPeriod) => void; allowAll?: boolean } = $props();

  const PRESETS = [7, 30, 90, 365];
  const today = new Date().toISOString().slice(0, 10);

  let picking = $state(false);
  const initial = untrack(() => value);
  let from = $state(initial.kind === 'range' ? initial.from : new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10));
  let to = $state(initial.kind === 'range' ? initial.to : today);
  const valid = $derived(Boolean(from && to && from <= to));

  function apply() {
    if (!valid) return;
    picking = false;
    onchange({ kind: 'range', from, to });
  }

  function label(d: number) {
    return d === 365 ? t('admin.period.year') : tp('admin.metrics.days', { n: d });
  }
</script>

<div class="pp" role="group" aria-label={t('admin.period.label')}>
  {#each PRESETS as d (d)}
    <button type="button" class="ins-btn" class:on={value.kind === 'days' && value.days === d} onclick={() => { picking = false; onchange({ kind: 'days', days: d }); }} data-testid={`admin-period-${d}`}>{label(d)}</button>
  {/each}
  {#if allowAll}
    <button type="button" class="ins-btn" class:on={value.kind === 'all'} onclick={() => { picking = false; onchange({ kind: 'all' }); }} data-testid="admin-period-all">{t('admin.period.all')}</button>
  {/if}
  <button type="button" class="ins-btn" class:on={value.kind === 'range' || picking} aria-expanded={picking} onclick={() => (picking = !picking)} data-testid="admin-period-range">
    {value.kind === 'range' && !picking ? `${value.from} → ${value.to}` : t('admin.period.range')}
  </button>
  {#if picking}
    <span class="pp-range">
      <input type="date" bind:value={from} min={FIRST_DAY} max={today} aria-label={t('admin.period.from')} data-testid="admin-period-from" />
      <span aria-hidden="true">→</span>
      <input type="date" bind:value={to} min={FIRST_DAY} max={today} aria-label={t('admin.period.to')} data-testid="admin-period-to" />
      <button type="button" class="ins-btn on" disabled={!valid} onclick={apply} data-testid="admin-period-apply">{t('admin.period.apply')}</button>
    </span>
  {/if}
</div>

<style>
  .pp { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .pp-range { display: inline-flex; align-items: center; gap: 6px; font-size: 0.78rem; color: var(--st-text-2); }

  .pp-range input {
    padding: 5px 8px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font-size: 0.78rem;
    color-scheme: light dark;
  }
</style>
