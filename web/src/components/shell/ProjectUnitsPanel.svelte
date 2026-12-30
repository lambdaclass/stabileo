<script lang="ts">
  import { t } from '../../lib/i18n';
  import InfoTip from '../InfoTip.svelte';
  import NewProjectsCard from './NewProjectsCard.svelte';
  import { projectSetup } from '../../lib/store/project-setup.svelte';
  import { newProjects } from '../../lib/store/new-projects.svelte';
  import { DECIMAL_QUANTITIES, fmtQ, unitQ } from '../../lib/store/display-units.svelte';
  import { MAX_DECIMALS, sameUnits } from '../../lib/model/project-setup';
  import { UNIT_SYSTEMS, type Quantity } from '../../lib/utils/units';
  import { axesStore } from '../../lib/axes/axes.svelte';
  import { axesInWords } from '../../lib/axes/in-words';
  import { sameChoice } from '../../lib/axes/frame';

  /** SI values with figures in every system: what a beam of a small building carries. */
  const SAMPLES: ReadonlyArray<[Quantity, number]> = [
    ['length', 6], ['force', 42.5], ['distributedLoad', 12.75], ['moment', 57.375], ['stress', 8.4], ['displacement', 0.0123],
  ];
  const start = $derived(newProjects.start);
  const startUnits = $derived(start.units ?? { system: 'SI' as const });
</script>

<div class="pu" data-testid="project-units">
  <div class="pu-systems" role="radiogroup" aria-label={t('config.units')}>
    {#each UNIT_SYSTEMS as u (u)}
      <label class="pu-system" class:on={projectSetup.system === u}>
        <input type="radio" name="pu-system" value={u} checked={projectSetup.system === u} onchange={() => projectSetup.setSystem(u)} data-testid="pu-system-{u}" />
        <span>{t(`config.unit${u}`)}</span>
      </label>
    {/each}
  </div>

  <div class="pu-sample" aria-label={t('projectUnits.sample')} data-testid="pu-sample">
    {#each SAMPLES as [q, v] (q)}
      <span class="pu-reading"><span class="pu-what">{t(`view.qty.${q}`)}</span> <strong>{fmtQ(v, q)}</strong> {unitQ(q)}</span>
    {/each}
  </div>

  <h5 class="pu-sub">{t('projectUnits.decimals')}<InfoTip text={t('projectUnits.decimalsTip')} /></h5>
  <div class="pu-decimals">
    {#each DECIMAL_QUANTITIES as q (q)}
      <label>
        <span>{t(`view.qty.${q}`)} <span class="pu-unit">({unitQ(q)})</span></span>
        <input type="number" min="0" max={MAX_DECIMALS} step="1" placeholder={t('view.decimalsAuto')} value={projectSetup.decimals[q] ?? ''}
          onchange={(e) => projectSetup.setDecimals(q, e.currentTarget.value === '' ? null : Number(e.currentTarget.value))} data-testid="pu-dec-{q}" />
      </label>
    {/each}
  </div>

  <NewProjectsCard testid="pu-new" now={t(`config.unit${startUnits.system}`)} same={sameUnits(projectSetup.units, startUnits)}
    action={t('projectUnits.useUnits')} onuse={() => newProjects.set({ units: projectSetup.capture().units })} />

  {#if __PUBLIC_FEATURES__.globalAxes}
    <h5 class="pu-sub">{t('axes.configLabel')}<InfoTip text={t('axes.configTip')} /></h5>
    <div class="pu-axes">
      <span data-testid="pu-axes-now">{axesInWords(axesStore.choice)}</span>
      <button type="button" class="pu-btn" onclick={() => { axesStore.pickerOpen = true; }} data-testid="pu-axes-open">{t('axes.configOpen')}</button>
    </div>
    <NewProjectsCard testid="pu-axes-new" now={axesInWords(newProjects.axes)} same={sameChoice(axesStore.choice, newProjects.axes)}
      action={t('projectUnits.useAxes')} onuse={() => newProjects.set({ axes: { ...axesStore.choice } })} />
  {/if}
</div>

<style>
  .pu { display: flex; flex-direction: column; gap: 4px; }
  .pu-systems { display: flex; flex-wrap: wrap; gap: 6px; }
  .pu-system {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    padding: 4px 12px;
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    background: var(--st-surface);
    color: var(--st-text-2);
    font-size: 0.78rem;
    cursor: pointer;
  }
  .pu-system:hover { background: var(--st-surface-3); color: var(--st-text); }
  .pu-system.on { background: var(--st-selected-bg); border-color: color-mix(in srgb, var(--st-accent) 45%, transparent); color: var(--st-accent); }
  .pu-system:focus-within { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  .pu-system input { position: absolute; opacity: 0; pointer-events: none; }
  .pu-sample {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 4px 16px;
    margin-top: 10px;
    padding: 9px 12px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    font-size: 0.76rem;
    color: var(--st-text);
  }
  .pu-reading { white-space: nowrap; }
  .pu-what { color: var(--st-text-2); }
  .pu-reading strong { font-weight: 600; font-variant-numeric: tabular-nums; }
  .pu-sub {
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 14px 0 4px;
    font-family: var(--st-mono);
    font-size: 0.62rem;
    font-weight: 400;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--st-text-3);
  }
  .pu-decimals { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px 14px; font-size: 0.74rem; color: var(--st-text-2); }
  .pu-decimals label { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .pu-unit { color: var(--st-text-3); }
  .pu-decimals input {
    width: 58px;
    height: 28px;
    padding: 0 6px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font: inherit;
    text-align: right;
  }
  .pu-decimals input:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  .pu-axes { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 0.76rem; color: var(--st-text); }
  .pu-btn {
    min-height: 28px;
    padding: 4px 10px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font: inherit;
    font-size: 0.74rem;
    cursor: pointer;
  }
  .pu-btn:hover { background: var(--st-surface-3); }
  @media (pointer: coarse) {
    .pu-system, .pu-btn, .pu-decimals input { min-height: 40px; }
  }
</style>
