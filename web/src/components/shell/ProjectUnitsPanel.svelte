<script lang="ts">
  import { t } from '../../lib/i18n';
  import InfoTip from '../InfoTip.svelte';
  import NewProjectsCard from './NewProjectsCard.svelte';
  import UnitRow from './UnitRow.svelte';
  import { projectSetup } from '../../lib/store/project-setup.svelte';
  import { newProjects } from '../../lib/store/new-projects.svelte';
  import { unitChoiceName } from '../../lib/store/display-units.svelte';
  import { sameUnits } from '../../lib/model/project-setup';
  import { UNIT_SYSTEMS } from '../../lib/utils/units';
  import { UNIT_KINDS, chosenUnits, type ForceUnit, type LengthUnit } from '../../lib/utils/unit-choice';
  import { FORCE_UNITS, LENGTH_UNITS } from '../../lib/utils/unit-atoms';
  import { axesStore } from '../../lib/axes/axes.svelte';
  import { axesInWords } from '../../lib/axes/in-words';
  import { sameChoice } from '../../lib/axes/frame';

  const now = $derived(chosenUnits(projectSetup.units));
  const start = $derived(newProjects.start);
  const startUnits = $derived(start.units ?? { system: 'SI' as const });
  const apart = UNIT_KINDS.filter((k) => k !== 'length' && k !== 'force');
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

  <div class="pu-base">
    <label>{t('view.qty.length')}
      <select value={now.length} onchange={(e) => projectSetup.setBase({ length: e.currentTarget.value as LengthUnit })} data-testid="pu-base-length">
        {#each LENGTH_UNITS as u (u)}<option value={u}>{u}</option>{/each}
      </select></label>
    <label>{t('view.qty.force')}
      <select value={now.force} onchange={(e) => projectSetup.setBase({ force: e.currentTarget.value as ForceUnit })} data-testid="pu-base-force">
        {#each FORCE_UNITS as u (u)}<option value={u}>{u}</option>{/each}
      </select></label>
    <InfoTip text={t('projectUnits.baseTip')} />
    {#if projectSetup.custom}
      <span class="pu-custom" data-testid="pu-custom">{t('projectUnits.custom')}</span>
      <button type="button" class="pu-btn" onclick={() => projectSetup.setSystem(projectSetup.units.system)} data-testid="pu-reset">{t('projectUnits.reset').replace('{name}', t(`config.unit${projectSetup.units.system}`))}</button>
    {/if}
  </div>

  <table class="pu-table">
    <thead><tr><th>{t('projectUnits.magnitude')}</th><th>{t('projectUnits.unit')}</th><th>{t('projectUnits.decimals')}<InfoTip text={t('projectUnits.decimalsTip')} /></th><th class="pu-read">{t('projectUnits.sample')}</th></tr></thead>
    <tbody>
      <UnitRow kind="length" /><UnitRow kind="force" />
      {#each apart as k (k)}<UnitRow kind={k} />{/each}
      <UnitRow kind="rotation" />
    </tbody>
  </table>

  <NewProjectsCard testid="pu-new" now={unitChoiceName(startUnits)} same={sameUnits(projectSetup.units, startUnits)}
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
  .pu-base { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 10px; font-size: 0.76rem; color: var(--st-text-2); }
  .pu-base label { display: inline-flex; align-items: center; gap: 6px; }
  .pu-base select {
    height: 28px;
    padding: 0 6px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font: inherit;
  }
  .pu-custom { color: var(--st-text); font-weight: 600; }
  .pu-table { width: 100%; margin-top: 10px; border-collapse: collapse; font-size: 0.76rem; }
  .pu-table th { padding: 4px 8px 4px 0; text-align: left; font-weight: 500; color: var(--st-text-3); border-bottom: 1px solid var(--st-hair); }
  .pu-table th.pu-read { text-align: right; padding-right: 0; }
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
    .pu-system, .pu-btn, .pu-base select { min-height: 40px; }
  }
</style>
