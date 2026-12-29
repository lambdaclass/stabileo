<script lang="ts">
  import type { Snippet } from 'svelte';
  import { i18n, t, tp } from '../lib/i18n';
  import type { ActiveRequirement } from '../lib/api/marketing-admin';
  import { DEFAULT_DEFINITION, DEFAULT_WEEKLY, mostDays, REQUIREMENTS, WEEKS, WINDOWS, type ActiveDefinition } from './active-definition.svelte';
  import { definitionCopy } from './definition-copy';
  import { fmtOverview } from './overview-copy';

  let {
    value,
    onchange,
    disabled = false,
    testid = 'active',
    children,
  }: {
    value: ActiveDefinition;
    onchange: (next: Partial<ActiveDefinition>) => void;
    disabled?: boolean;
    testid?: string;
    children?: Snippet;
  } = $props();

  const copy = $derived(definitionCopy(i18n.locale));
  const one = $derived(value.minDays === 1);
  const windows = $derived(withCurrent(WINDOWS, value.window));
  const weeks = $derived(withCurrent(WEEKS, value.weeks));

  function withCurrent(options: number[], current: number | null): number[] {
    return current === null || options.includes(current) ? options : [...options, current].sort((a, b) => a - b);
  }

  function setWeekly(on: boolean) {
    if (on === (value.weeks !== null)) return;
    onchange(on ? DEFAULT_WEEKLY : { minDays: DEFAULT_DEFINITION.minDays, window: DEFAULT_DEFINITION.window, weeks: null, minWeeks: null });
  }

  function setWeeks(next: number) {
    onchange({ weeks: next, minWeeks: value.minWeeks === value.weeks ? next : value.minWeeks });
  }
</script>

{#snippet stepper(n: number, most: number, set: (n: number) => void, fewer: string, more: string, id: string)}
  <span class="def-step">
    <button type="button" disabled={disabled || n <= 1} onclick={() => set(n - 1)} aria-label={fewer} data-testid={`${id}-less`}>−</button>
    <output data-testid={id}>{n}</output>
    <button type="button" disabled={disabled || n >= most} onclick={() => set(n + 1)} aria-label={more} data-testid={`${id}-more`}>+</button>
  </span>
{/snippet}

<div class="def" role="group" aria-label={t('admin.life.definition')} title={value.weeks ? copy.weeklyHelp : t('admin.life.definitionHelp')} data-testid={`${testid}-definition`}>
  <span class="def-seg" role="radiogroup" aria-label={copy.rhythm}>
    <button type="button" role="radio" {disabled} class:on={!value.weeks} aria-checked={!value.weeks} onclick={() => setWeekly(false)} data-testid={`${testid}-rhythm-period`}>{copy.period}</button>
    <button type="button" role="radio" {disabled} class:on={!!value.weeks} aria-checked={!!value.weeks} onclick={() => setWeekly(true)} data-testid={`${testid}-rhythm-weekly`}>{copy.weekly}</button>
  </span>
  <span class="def-lead">{copy.lead}</span>
  {@render stepper(value.minDays, mostDays(value), (n) => onchange({ minDays: n }), t('admin.life.fewer'), t('admin.life.more'), `${testid}-days`)}
  {#if value.weeks}
    <span>{one ? copy.dayAWeek : copy.daysAWeek}</span>
    {@render stepper(value.minWeeks ?? value.weeks, value.weeks, (n) => onchange({ minWeeks: n }), copy.fewerWeeks, copy.moreWeeks, `${testid}-min-weeks`)}
    <span>{copy.ofLast}</span>
    <select value={value.weeks} {disabled} onchange={(e) => setWeeks(Number(e.currentTarget.value))} aria-label={copy.weeksLabel} data-testid={`${testid}-weeks`}>
      {#each weeks as w (w)}<option value={w}>{fmtOverview(copy.weeks, { n: w })}</option>{/each}
    </select>
  {:else}
    <span>{one ? copy.dayIn : copy.daysIn}</span>
    <select value={value.window} {disabled} onchange={(e) => onchange({ window: Number(e.currentTarget.value) })} aria-label={t('admin.life.window')} data-testid={`${testid}-window`}>
      {#each windows as w (w)}<option value={w}>{tp('admin.metrics.days', { n: w })}</option>{/each}
    </select>
  {/if}
  <select value={value.require ?? ''} {disabled} onchange={(e) => onchange({ require: (e.currentTarget.value || null) as ActiveRequirement | null })} aria-label={t('admin.life.require')} data-testid={`${testid}-require`}>
    <option value="">{t('admin.life.req.none')}</option>
    {#each REQUIREMENTS as r (r)}<option value={r}>{t(`admin.life.req.${r}`)}</option>{/each}
  </select>
  {@render children?.()}
</div>

<style>
  .def { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; font-size: 0.76rem; color: var(--st-text-2); }
  .def-lead { color: var(--st-text); }
  .def-seg, .def-step { display: inline-flex; align-items: stretch; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; }
  .def-seg { margin-right: 4px; }
  .def-seg button { padding: 2px 8px; background: none; border: none; color: var(--st-text-2); font: inherit; cursor: pointer; }
  .def-seg button + button { border-left: 1px solid var(--st-hair-strong); }
  .def-seg button.on { background: var(--st-surface-3); color: var(--st-text); }
  .def-step button { width: 20px; padding: 0; background: var(--st-surface-2); border: none; color: var(--st-text-2); font: inherit; cursor: pointer; }
  .def-step button:hover:not(:disabled), .def-seg button:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .def button:focus-visible { outline: 2px solid var(--st-accent); outline-offset: -2px; }
  .def button:disabled { opacity: 0.4; cursor: default; }
  .def-step output { min-width: 2.2ch; padding: 2px 4px; text-align: center; color: var(--st-text); font-variant-numeric: tabular-nums; }
  .def select { padding: 2px 4px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text); font: inherit; }
</style>
