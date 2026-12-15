<script lang="ts">
  import { t, tp } from '../lib/i18n';
  import { activeDefinition, MAX_MIN_DAYS, REQUIREMENTS, WINDOWS } from './active-definition.svelte';
  import type { ActiveRequirement } from '../lib/api/marketing-admin';

  let { onchange }: { onchange?: () => void } = $props();

  const d = $derived(activeDefinition.value);
  const most = $derived(Math.min(d.window, MAX_MIN_DAYS));

  function set(next: Parameters<typeof activeDefinition.set>[0]) {
    activeDefinition.set(next);
    onchange?.();
  }
</script>

<div class="def" role="group" aria-label={t('admin.life.definition')} title={t('admin.life.definitionHelp')} data-testid="active-definition">
  <span class="def-lead">{t('admin.life.lead')}</span>
  <span class="def-step">
    <button type="button" disabled={d.minDays <= 1} onclick={() => set({ minDays: d.minDays - 1 })} aria-label={t('admin.life.fewer')} data-testid="active-days-less">−</button>
    <output data-testid="active-days">{d.minDays}</output>
    <button type="button" disabled={d.minDays >= most} onclick={() => set({ minDays: d.minDays + 1 })} aria-label={t('admin.life.more')} data-testid="active-days-more">+</button>
  </span>
  <span>{t('admin.life.daysIn')}</span>
  <select value={d.window} onchange={(e) => set({ window: Number(e.currentTarget.value) })} aria-label={t('admin.life.window')} data-testid="active-window">
    {#each WINDOWS as w (w)}<option value={w}>{tp('admin.metrics.days', { n: w })}</option>{/each}
  </select>
  <select value={d.require ?? ''} onchange={(e) => set({ require: (e.currentTarget.value || null) as ActiveRequirement | null })} aria-label={t('admin.life.require')} data-testid="active-require">
    <option value="">{t('admin.life.req.none')}</option>
    {#each REQUIREMENTS as r (r)}<option value={r}>{t(`admin.life.req.${r}`)}</option>{/each}
  </select>
  {#if !activeDefinition.isDefault}
    <button type="button" class="def-reset" onclick={() => { activeDefinition.reset(); onchange?.(); }} title={t('admin.life.reset')} aria-label={t('admin.life.reset')} data-testid="active-reset">↺</button>
  {/if}
</div>

<style>
  .def { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; font-size: 0.76rem; color: var(--st-text-2); }
  .def-lead { color: var(--st-text); }
  .def-step { display: inline-flex; align-items: stretch; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; }
  .def-step button { width: 20px; padding: 0; background: var(--st-surface-2); border: none; color: var(--st-text-2); font: inherit; cursor: pointer; }
  .def-step button:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .def-step button:disabled { opacity: 0.4; cursor: default; }
  .def-step output { min-width: 2.2ch; padding: 2px 4px; text-align: center; color: var(--st-text); font-variant-numeric: tabular-nums; }
  .def select { padding: 2px 4px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text); font: inherit; }
  .def-reset { padding: 0 4px; background: none; border: none; color: var(--st-text-2); font: inherit; cursor: pointer; }
  .def-reset:hover { color: var(--st-text); }
</style>
