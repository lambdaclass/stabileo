<script lang="ts">
  import { i18n, t } from '../../../lib/i18n';
  import type { Building } from '../../../lib/building/building';
  import { dateSaid } from '../../../lib/building/works/records';
  import { dueOn, givenTo, isLate, lookAgain, photosOf, stateOf } from '../../../lib/building/walk/marks';
  import { TONE, whereOf } from '../../../lib/building/walk/say';
  import type { Mark, WalkData } from '../../../lib/building/walk/types';

  let { m, d, b, onopen }: { m: Mark; d: WalkData; b: Building; onopen: () => void } = $props();
  const photo = $derived(photosOf(m)[0]), state = $derived(stateOf(m)), late = $derived(isLate(m)), look = $derived(!!lookAgain(m, d, b));
</script>

<button class="line" onclick={onopen} data-testid="mark-row">
  <i style:background={TONE[m.kind === 'progress' ? 'progress' : state]}>{m.number}</i>
  {#if photo}<img src={photo.thumb} alt="" />{/if}
  <span><b class:void={state === 'void'}>{m.text || t(`works.markKind.${m.kind}`)}</b><small>{[whereOf(m, d, b), givenTo(m)].filter(Boolean).join(' · ')}</small></span>
  <em class:late class:due={!late && look}>{late || (dueOn(m) && state === 'open') ? dateSaid(dueOn(m), i18n.locale) : m.kind === 'progress' ? t('works.markKind.progress') : t(`works.markState.${state}`)}{#if look}<small>{t('works.look.short')}</small>{/if}</em>
</button>

<style>
  i { flex: none; display: grid; place-items: center; min-width: 27px; height: 27px; border-radius: 14px; color: var(--st-surface); font: 700 0.72rem var(--st-sans); } img { flex: none; width: 42px; height: 42px; object-fit: cover; border-radius: var(--st-radius); }
  b { font-weight: 500; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; } .void { text-decoration: line-through; }
</style>
