<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { currentBuilding } from '../../../lib/building/project';
  import { dateSaid } from '../../../lib/building/works/records';
  import type { Panel } from '../../../lib/building/works/ui.svelte';
  import { givenTo, isLate, lookAgain, openWalk, stateOf, walkData } from '../../../lib/building/walk/marks';
  import type { Mark } from '../../../lib/building/walk/types';
  import MarkRow from './MarkRow.svelte';

  let { go, begin }: { go: (p: Panel) => void; begin: () => void } = $props();
  const d = $derived(walkData()), b = $derived(currentBuilding());
  const FILTERS = ['open', 'late', 'look', 'fixed', 'closed', 'all'] as const;
  type Filter = (typeof FILTERS)[number];
  let filter = $state<Filter>('open'), who = $state(''), walk = $state('');
  const fits = (m: Mark, f: Filter): boolean => f === 'all' || (f === 'late' ? isLate(m) : f === 'look' ? !!lookAgain(m, d, b) : m.kind !== 'progress' && stateOf(m) === f);
  const mine = $derived(d.marks.filter((m) => (!who || givenTo(m) === who) && (!walk || m.walkId === walk)));
  const counts = $derived(Object.fromEntries(FILTERS.map((f) => [f, mine.filter((m) => fits(m, f)).length])) as Record<Filter, number>);
  const list = $derived(mine.filter((m) => fits(m, filter)).sort((x, y) => Number(isLate(y)) - Number(isLate(x)) || y.number - x.number));
  const people = $derived([...new Set(d.marks.map(givenTo).filter(Boolean))].sort((x, y) => x.localeCompare(y)));
  const walks = $derived([...d.walks].reverse());
</script>

<div class="list" data-testid="works-marks">
  {#if !d.marks.length}
    <div class="first"><p class="lb">{t('works.mark.none')}</p><p class="sub">{t('works.mark.noneTip')}</p><button class="go" onclick={begin} data-testid="marks-begin">{t(openWalk(d) ? 'works.walk.go' : 'works.walk.start')}</button></div>
  {:else}
    <div class="strip">{#each FILTERS.filter((f) => f === 'open' || f === 'all' || counts[f]) as f (f)}<button class:on={filter === f} aria-pressed={filter === f} onclick={() => (filter = f)} data-testid="marks-{f}">{t(f === 'look' ? 'works.look.short' : f === 'late' || f === 'all' ? `works.markFilter.${f}` : `works.markState.${f}`)} <b>{counts[f]}</b></button>{/each}</div>
    <div class="strip"><select bind:value={who} aria-label={t('works.mark.to')}><option value="">{t('works.mark.anyone')}</option>{#each people as p (p)}<option>{p}</option>{/each}</select><select bind:value={walk} aria-label={t('works.walk.all')} data-testid="marks-walk"><option value="">{t('works.walk.all')}</option>{#each walks as w (w.id)}<option value={w.id}>{tp('works.walk.n', { n: w.number })} · {dateSaid(w.at, i18n.locale)}</option>{/each}</select>{#if walk}<button onclick={() => go({ kind: 'walk', id: walk })}>{t('works.walk.see')}</button>{/if}<button onclick={() => go({ kind: 'report', ...(walk ? { walkId: walk } : {}) })} data-testid="marks-report">{t('works.panel.report')}</button></div>
    <div class="scroll">{#each list as m (m.id)}<MarkRow {m} {d} {b} onopen={() => go({ kind: 'mark', id: m.id })} />{/each}{#if !list.length}<p class="sub">{t(counts.all && filter === 'open' ? 'works.mark.allDone' : 'works.mark.noneHere')}</p>{/if}</div>
  {/if}
</div>

<style>
  .list { display: flex; flex-direction: column; flex: 1; min-height: 0; } .strip { display: flex; gap: 7px; padding: 7px 12px; border-bottom: 1px solid var(--st-hair); overflow-x: auto; flex: none; } .strip select { width: auto !important; flex: 0 1 auto; } .strip button { white-space: nowrap; border-radius: 99px !important; } .strip b { font-variant-numeric: tabular-nums; } .on { background: var(--st-selected-bg) !important; color: var(--st-accent) !important; font-weight: 600; }
  .scroll { flex: 1; overflow: auto; padding: 12px; display: grid; gap: 6px; align-content: start; grid-auto-rows: max-content; max-width: 860px; } .first { margin: auto; padding: 20px; max-width: 420px; text-align: center; display: grid; gap: 12px; justify-items: center; } .first p { margin: 0; }
</style>
