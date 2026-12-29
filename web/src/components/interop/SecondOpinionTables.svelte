<script lang="ts">
  import { t, tp, i18n } from '../../lib/i18n';
  import type { Difference, Family, SecondOpinion } from '../../lib/interop/second-opinion/compare';
  import { verdictOf } from '../../lib/interop/second-opinion/compare';
  import { formatValue } from '../../lib/interop/second-opinion/format';

  let { opinion, onselect }: { opinion: SecondOpinion; onselect: (d: Difference) => void } = $props();

  type View = 'differences' | 'modes' | 'drifts';
  let view = $state<View>('differences');
  let family = $state<Family | ''>('');
  let onlyDiffering = $state(false);

  const families = $derived(opinion.families.filter((f) => f.compared > 0).map((f) => f.family));
  const rows = $derived(opinion.differences
    .filter((d) => (!family || d.family === family) && (!onlyDiffering || verdictOf(d.rel) !== 'agree'))
    .sort((a, b) => b.rel - a.rel || Math.abs(b.theirs) - Math.abs(a.theirs))
    .slice(0, 400));
  const number = $derived({ format: (v: number) => formatValue(v, i18n.locale) });
  const percent = (rel: number | null) => (rel === null ? '–' : `${(rel * 100).toLocaleString(i18n.locale, { maximumFractionDigits: rel < 0.1 ? 2 : 1 })} %`);
  const selectable = (d: Difference) => d.family === 'reactions' || d.family === 'displacements' || d.family === 'forces';
</script>

<div class="sot" data-testid="second-opinion-tables">
  <div class="sot-tabs" role="tablist">
    <button type="button" role="tab" aria-selected={view === 'differences'} class:on={view === 'differences'} onclick={() => (view = 'differences')} data-testid="so-tab-differences">{t('secondOpinion.tab.differences')}</button>
    {#if opinion.modes.length}<button type="button" role="tab" aria-selected={view === 'modes'} class:on={view === 'modes'} onclick={() => (view = 'modes')} data-testid="so-tab-modes">{t('secondOpinion.tab.modes')}</button>{/if}
    {#if opinion.drifts.length}<button type="button" role="tab" aria-selected={view === 'drifts'} class:on={view === 'drifts'} onclick={() => (view = 'drifts')} data-testid="so-tab-drifts">{t('secondOpinion.tab.drifts')}</button>{/if}
  </div>

  {#if view === 'differences'}
    <div class="sot-tools">
      <label><span>{t('secondOpinion.col.family')}</span>
        <select bind:value={family} data-testid="so-family-filter">
          <option value="">{t('secondOpinion.allFamilies')}</option>
          {#each families as f (f)}<option value={f}>{t(`secondOpinion.family.${f}`)}</option>{/each}
        </select>
      </label>
      <label class="sot-check"><input type="checkbox" bind:checked={onlyDiffering} data-testid="so-only-differing" /> {t('secondOpinion.onlyDiffering')}</label>
    </div>
    {#if rows.length === 0}
      <p class="sot-empty">{t('secondOpinion.noRows')}</p>
    {:else}
      <table class="sot-table">
        <thead><tr>
          <th>{t('secondOpinion.col.family')}</th><th>{t('secondOpinion.col.case')}</th><th>{t('secondOpinion.col.item')}</th><th>{t('secondOpinion.col.component')}</th>
          <th class="num">{tp('secondOpinion.col.theirs', { program: t(`secondOpinion.program.${opinion.program}`) })}</th><th class="num">{t('secondOpinion.col.ours')}</th><th class="num">{t('secondOpinion.col.difference')}</th><th></th>
        </tr></thead>
        <tbody>
          {#each rows as d, k (k)}
            <tr class={`v-${verdictOf(d.rel)}`} data-testid="so-row">
              <td>{t(`secondOpinion.family.${d.family}`)}</td><td>{d.case}</td><td>{d.item}</td><td>{d.component}</td>
              <td class="num">{number.format(d.theirs)}</td><td class="num">{number.format(d.ours)}</td><td class="num rel">{percent(d.rel)}</td>
              <td>{#if selectable(d)}<button type="button" class="sot-link" onclick={() => onselect(d)} data-testid="so-select">{t('secondOpinion.showInModel')}</button>{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {:else if view === 'modes'}
    <table class="sot-table" data-testid="so-modes">
      <thead><tr><th>{t('secondOpinion.col.mode')}</th><th class="num">{tp('secondOpinion.col.theirsPeriod', { program: t(`secondOpinion.program.${opinion.program}`) })}</th><th class="num">{t('secondOpinion.col.oursPeriod')}</th><th class="num">{t('secondOpinion.col.difference')}</th><th>{t('secondOpinion.col.direction')}</th></tr></thead>
      <tbody>
        {#each opinion.modes as m (m.mode)}
          <tr class={m.rel === null ? '' : `v-${verdictOf(m.rel)}`}>
            <td>{m.mode}</td><td class="num">{number.format(m.theirs)}</td><td class="num">{m.ours === null ? '–' : number.format(m.ours)}</td><td class="num rel">{percent(m.rel)}</td>
            <td>{m.theirsDir ?? ''}{m.oursDir && m.oursDir !== m.theirsDir ? ` / ${m.oursDir}` : ''}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="sot-note">{t('secondOpinion.modesNote')}</p>
  {:else}
    <table class="sot-table" data-testid="so-drifts">
      <thead><tr><th>{t('secondOpinion.col.story')}</th><th>{t('secondOpinion.col.case')}</th><th>{t('secondOpinion.col.direction')}</th><th class="num">{tp('secondOpinion.col.theirs', { program: t(`secondOpinion.program.${opinion.program}`) })}</th><th class="num">{t('secondOpinion.col.ours')}</th><th class="num">{t('secondOpinion.col.difference')}</th></tr></thead>
      <tbody>
        {#each opinion.drifts as d, k (k)}
          <tr class={d.rel === null ? '' : `v-${verdictOf(d.rel)}`}>
            <td>{d.story}</td><td>{d.case}</td><td>{d.dir}</td><td class="num">{number.format(d.theirs)}</td><td class="num">{d.ours === null ? '–' : number.format(d.ours)}</td><td class="num rel">{percent(d.rel)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="sot-note">{t('secondOpinion.driftsNote')}</p>
  {/if}
</div>

<style>
  .sot { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .sot-tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--st-hair); }
  .sot-tabs button { font: inherit; font-size: 0.78rem; padding: 6px 10px; background: none; border: 0; border-bottom: 2px solid transparent; color: var(--st-text-2); cursor: pointer; }
  .sot-tabs button.on { color: var(--st-text); border-bottom-color: var(--st-interactive); }
  .sot-tools { display: flex; align-items: center; gap: 8px 16px; flex-wrap: wrap; font-size: 0.74rem; color: var(--st-text-2); }
  .sot-tools label { display: inline-flex; align-items: center; gap: 6px; }
  .sot-tools select { font: inherit; height: 26px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .sot-table { width: 100%; border-collapse: collapse; font-size: 0.76rem; }
  .sot-table th { position: sticky; top: 0; background: var(--st-surface); text-align: left; font-weight: 600; color: var(--st-text-2); padding: 4px 8px; border-bottom: 1px solid var(--st-hair-strong); }
  .sot-table td { padding: 3px 8px; border-bottom: 1px solid var(--st-hair); white-space: nowrap; }
  .num, .sot-table th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .v-agree .rel { color: var(--st-green-text); }
  .v-close .rel { color: var(--st-amber-text); }
  .v-differ .rel { color: var(--st-red-text); font-weight: 600; }
  .sot-link { font: inherit; font-size: 0.72rem; background: none; border: 0; color: var(--st-interactive); cursor: pointer; padding: 0; }
  .sot-empty, .sot-note { margin: 0; font-size: 0.74rem; color: var(--st-text-3); }
  .sot-link:focus-visible, .sot-tabs button:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
