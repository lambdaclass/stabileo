<script lang="ts">
  /**
   * The group's family, lightest first, each profile with the ratio it would have against the
   * analysis the sheet was checked on. Picking one writes it to the group; the forces it moves are
   * only known after the model is solved again.
   */
  import { num } from '../../../lib/steel-sheets/format';
  import { untrack } from 'svelte';
  import { t, tp } from '../../../lib/i18n';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import type { SheetGroup } from '../../../lib/steel-sheets/sheet';
  import SteelRatioBar from './SteelRatioBar.svelte';
  import type { CandidateReading } from '../../../lib/store/steel-sheets.svelte';

  let { group, validated }: { group: SheetGroup; validated: boolean } = $props();
  const list = $derived(steelSheets.candidates(group));
  $effect(() => {
    const g = group;
    untrack(() => steelSheets.readCandidates(g));
    return () => untrack(() => steelSheets.stopCandidates(g.key));
  });
  const OVER = '>' as const;
  const passes = (r: CandidateReading | undefined) => !!r && 'trial' in r && !r.atLeast && r.trial.verdict !== 'fail' && r.trial.verdict !== 'skipped';
  /** The first that passes, once every lighter one is read. */
  const lightest = $derived.by(() => {
    for (const c of list) {
      if (!c.reading) return undefined;
      if (passes(c.reading)) return c.profile.name;
    }
    return undefined;
  });
</script>

<div class="spp" data-testid="steel-profile-picker">
  <p class="spp-h">{tp('steelSheet.picker.head', { family: group.profile?.family ?? '' })}</p>
  {#if list.length === 0}
    <p class="spp-e">{t('steelSheet.picker.none')}</p>
  {:else}
    <ul>
      {#each list as c (c.profile.name)}
        <li class:cur={c.profile.name === group.profile?.name}>
          <button
            onclick={() => steelSheets.changeProfile(group, c.profile)}
            disabled={c.profile.name === group.profile?.name}
            data-testid="steel-profile-option-{c.profile.name}"
            data-read={c.reading ? 'yes' : 'no'}
          >
            <span class="spp-n">{c.profile.name}</span>
            <span class="spp-w">{tp('steelSheet.picker.weight', { w: num(c.profile.weight, 1) })}</span>
            {#if !c.reading}
              <span class="spp-wait" title={t('steelSheet.picker.reading')} data-testid="steel-profile-reading">…</span>
            {:else if 'over' in c.reading}
              <SteelRatioBar ratio={1} bound={OVER} {validated} title={t('steelSheet.picker.over')} />
            {:else if 'trial' in c.reading}
              <SteelRatioBar ratio={c.reading.trial.ratio} bound={c.reading.atLeast ? '≥' : undefined} {validated} title={c.reading.atLeast ? t('steelSheet.picker.atLeast') : undefined} />
            {:else}
              <SteelRatioBar ratio={null} {validated} />
            {/if}
            {#if c.profile.name === lightest}<span class="spp-tag">{t('steelSheet.picker.lightest')}</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .spp-h { margin: 0 0 6px; font-size: 0.74rem; color: var(--st-text-3); }
  .spp-e { font-size: 0.74rem; color: var(--st-text-3); }
  ul { list-style: none; margin: 0; padding: 0; max-height: 260px; overflow-y: auto; border: 1px solid var(--st-hair); border-radius: 4px; }
  li + li { border-top: 1px solid var(--st-hair); }
  button { display: grid; grid-template-columns: 1fr auto 110px auto; align-items: center; gap: 8px; width: 100%; padding: 5px 8px; background: none; border: 0; font: inherit; font-size: 0.74rem; color: var(--st-text); cursor: pointer; text-align: left; }
  button:hover:not(:disabled) { background: var(--st-surface-2); }
  button:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: -2px; }
  li.cur button { background: var(--st-selected-bg); cursor: default; }
  .spp-n { font-weight: 600; font-variant-numeric: tabular-nums; }
  .spp-w { color: var(--st-text-3); font-size: 0.74rem; }
  .spp-wait { color: var(--st-text-3); font-size: 0.74rem; min-width: 64px; }
  .spp-tag { font-size: 0.74rem; padding: 1px 6px; border-radius: 8px; background: var(--st-surface-3); color: var(--st-text-2); }
</style>
