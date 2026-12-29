<!-- The slab's bars over the supports of a composite beam, and its composite joint (NBR 8800 L.2.4 and Annex O). -->
<script lang="ts">
  import InfoTip from '../../../InfoTip.svelte';
  import { t } from '../../../../lib/i18n';
  import { num } from '../../../../lib/steel-sheets/format';

  let { cf = $bindable() }: { cf: Record<string, string> } = $props();
  const seated = $derived(!!cf.jKind && cf.jKind !== 'endPlate');
</script>

<fieldset data-testid="mat-composite-hogging">
  <legend>{t('hog.title')}<InfoTip text={t('hog.hint')} /></legend>
  <label>{t('hog.as')} <input inputmode="decimal" bind:value={cf.hAs} data-testid="hog-as" /></label>
  <label>Ø (mm) <input inputmode="decimal" bind:value={cf.hD} data-testid="hog-d" /></label>
  <label>{t('hog.y')} <input inputmode="decimal" bind:value={cf.hY} data-testid="hog-y" /></label>
  <label>{t('hog.studs')} <input inputmode="numeric" bind:value={cf.hN} data-testid="hog-n" /></label>
  <label>wk (mm) <input inputmode="decimal" bind:value={cf.hWk} data-testid="hog-wk" /></label>
  <label>{t('hog.joint')}<select bind:value={cf.jKind} data-testid="hog-joint">
    <option value="">{t('hog.joint.none')}</option>
    {#each ['endPlate', 'webAngles', 'finPlate', 'seat'] as k (k)}<option value={k}>{t(`hog.joint.${k}`)}</option>{/each}
  </select></label>
  {#if cf.jKind}
    <label>{t('hog.ha')} <input inputmode="decimal" bind:value={cf.jHa} data-testid="hog-ha" /></label>
    <label>βvm <select bind:value={cf.jBeta} data-testid="hog-beta"><option value="0.85">{num(0.85, 2)}</option><option value="0.9">{num(0.9, 2)}</option><option value="0.95">{num(0.95, 2)}</option></select></label>
    <label>{t('hog.load')} <select bind:value={cf.jLoad}><option value="uniform">{t('hog.load.uniform')}</option><option value="thirds">{t('hog.load.thirds')}</option></select></label>
  {/if}
  {#if seated}
    <label>{t('hog.bolt')} <input inputmode="decimal" bind:value={cf.jBolt} data-testid="hog-bolt" /></label>
    <label>{t('hog.grade')} <select bind:value={cf.jGrade}><option value="8.8">8.8</option><option value="10.9">10.9</option></select></label>
    <label>{t('hog.rows')} <input inputmode="numeric" bind:value={cf.jRows} data-testid="hog-rows" /></label>
    <label>{t('hog.pitch')} <input inputmode="decimal" bind:value={cf.jPitch} /></label>
    <label>{t('hog.seatT')} <input inputmode="decimal" bind:value={cf.jT} /></label>
    <label>{t('hog.seatB')} <input inputmode="decimal" bind:value={cf.jB} /></label>
    <label>fy (MPa) <input inputmode="decimal" bind:value={cf.jFy} /></label>
    <label>fu (MPa) <input inputmode="decimal" bind:value={cf.jFu} /></label>
  {/if}
</fieldset>

<style>
  fieldset { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: end; flex-basis: 100%; min-width: 0; margin: 0; border: 1px solid var(--st-hair); font-size: 0.66rem; color: var(--st-text-2); }
  label { display: flex; flex-direction: column; gap: 0.1rem; }
  input, select { font-size: 0.72rem; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 3px; padding: 0.1rem 0.3rem; }
  input { width: 5.5rem; }
</style>
