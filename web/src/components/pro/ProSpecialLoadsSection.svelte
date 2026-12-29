<script lang="ts" module>
  // The config and its default live with the dialog's other sections (`auto-loads-sections.ts`).
  import type { SpecialLoadsConfig } from './auto-loads-sections';
  /** CIRSOC 101-2025 Tabla 3.2, soil unit weights, kN/m³. */
  export const SOIL_WEIGHTS: ReadonlyArray<{ key: string; gamma: number }> = [
    { key: 'clayDry', gamma: 9.9 }, { key: 'clayWet', gamma: 17.3 }, { key: 'clayGravelDry', gamma: 15.7 },
    { key: 'sandGravelLoose', gamma: 15.7 }, { key: 'sandGravelDense', gamma: 17.3 }, { key: 'sandGravelWet', gamma: 18.9 },
    { key: 'siltLoose', gamma: 12.3 }, { key: 'siltCompact', gamma: 15.1 }, { key: 'siltVeryWet', gamma: 17 },
    { key: 'clayUnder', gamma: 12.6 }, { key: 'sandUnder', gamma: 9.4 }, { key: 'sandClayUnder', gamma: 10.2 },
    { key: 'riverMud', gamma: 14.1 }, { key: 'topsoil', gamma: 11 },
  ];
</script>

<script lang="ts">
  import InfoTip from '../InfoTip.svelte';
  import { userComponent, axisName } from '../../lib/axes/display';
  /**
   * T, H and F in the regulation load generator (`engine/loads/special-loads.ts`): a temperature
   * change on every member and shell, in both senses, the soil's lateral pressure on the vertical
   * shells below the grade that retain it, and a fluid's pressure below its level on the shells that
   * hold it; a point in plan on the soil's side, or inside the fluid, says which when the plan
   * cannot (a lone retaining wall).
   */
  import { t } from '../../lib/i18n';
  import QuantityInput from './loads/QuantityInput.svelte';
  import { fmtQ, unitQ } from '../../lib/store/display-units.svelte';

  interface Props { config: SpecialLoadsConfig }
  let { config = $bindable() }: Props = $props();

  /*
   * An emptied number field reaches bind:value as null, and the plan used to take it: a null ΔT
   * put {dtUniform: null} on every member, an empty level or point read as 0. Only a number is
   * written; an emptied field keeps the value before it, and shows it again on leaving.
   */
  const setNum = <K extends string>(o: Record<K, number>, k: K) => (v: number | null) => {
    if (typeof v === 'number' && Number.isFinite(v)) o[k] = v;
  };
  const reshow = (v: number) => (e: FocusEvent) => {
    const el = e.currentTarget as HTMLInputElement;
    if (!Number.isFinite(el.valueAsNumber)) el.value = String(v);
  };
</script>

<div class="al-pane-body" data-testid="al-special-section">
  <div class="al-sub">
    <label class="al-check"><input type="checkbox" bind:checked={config.thermal.on} data-testid="al-thermal" /> {t('autoLoad.special.thermal')}</label>
    {#if config.thermal.on}
      <div class="al-row">
        <label class="al-field al-field-narrow"><span class="al-label">ΔT</span>
          <QuantityInput bind:value={config.thermal.dt} quantity="temperatureDelta" testid="al-thermal-dt" wrap="al-unit-field" /></label>
        <label class="al-field al-field-narrow"><span class="al-label">{t('autoLoad.special.gradient')}</span>
          <QuantityInput bind:value={config.thermal.grad} quantity="temperatureDelta" wrap="al-unit-field" /></label>
      </div>
    {/if}
  </div>
  <div class="al-sub">
    <label class="al-check"><input type="checkbox" bind:checked={config.soil.on} data-testid="al-soil" /> {t('autoLoad.special.soil')}{#if config.soil.on}<InfoTip text={t('autoLoad.special.soilHint')} />{/if}</label>
    {#if config.soil.on}
      <div class="al-row">
        <label class="al-field al-field-narrow"><span class="al-label">{t('autoLoad.special.grade')}</span>
          <QuantityInput bind:value={() => userComponent(2, config.soil.gradeZ, 'vector'), (v) => (config.soil.gradeZ = userComponent(2, v, 'vector'))} quantity="length" testid="al-soil-grade" wrap="al-unit-field" /></label>
        <label class="al-field"><span class="al-label">{t('autoLoad.special.soilType')}</span>
          <select value={SOIL_WEIGHTS.find((s) => s.gamma === config.soil.gamma)?.key ?? ''} onchange={(e) => { const s = SOIL_WEIGHTS.find((x) => x.key === e.currentTarget.value); if (s) config.soil.gamma = s.gamma; }}>
            <option value="" disabled>{t('autoLoad.special.typed')}</option>
            {#each SOIL_WEIGHTS as s (s.key)}<option value={s.key}>{t(`autoLoad.special.soil.${s.key}`)} · {fmtQ(s.gamma, 'density')} {unitQ('density')}</option>{/each}
          </select></label>
        <label class="al-field al-field-narrow"><span class="al-label">γ</span>
          <QuantityInput bind:value={config.soil.gamma} quantity="density" testid="al-soil-gamma" wrap="al-unit-field" /></label>
        <label class="al-field al-field-narrow"><span class="al-label">K</span>
          <input type="number" step="0.05" min="0" max="1.5" bind:value={() => config.soil.k, setNum(config.soil, 'k')} onblur={reshow(config.soil.k)} data-testid="al-soil-k" /></label>
        <label class="al-field al-field-narrow"><span class="al-label">{t('autoLoad.special.surcharge')}</span>
          <QuantityInput bind:value={config.soil.surcharge} quantity="areaLoad" min={0} wrap="al-unit-field" /></label>
      </div>
      <label class="al-check"><input type="checkbox" bind:checked={config.soil.permanent} /> {t('autoLoad.special.permanent')}</label>
      <label class="al-check"><input type="checkbox" bind:checked={config.soil.sideOn} data-testid="al-soil-side" /> {t('autoLoad.special.soilSide')}</label>
      {#if config.soil.sideOn}
        <div class="al-row">
          <label class="al-field al-field-narrow"><span class="al-label">{axisName(0)}</span>
            <QuantityInput bind:value={() => userComponent(0, config.soil.sideX, 'vector'), (v) => (config.soil.sideX = userComponent(0, v, 'vector'))} quantity="length" testid="al-soil-side-x" wrap="al-unit-field" /></label>
          <label class="al-field al-field-narrow"><span class="al-label">{axisName(1)}</span>
            <QuantityInput bind:value={() => userComponent(1, config.soil.sideY, 'vector'), (v) => (config.soil.sideY = userComponent(1, v, 'vector'))} quantity="length" testid="al-soil-side-y" wrap="al-unit-field" /></label>
        </div>
      {/if}
    {/if}
  </div>
  <div class="al-sub">
    <label class="al-check"><input type="checkbox" bind:checked={config.fluid.on} data-testid="al-fluid" /> {t('autoLoad.special.fluid')}{#if config.fluid.on}<InfoTip text={t('autoLoad.special.fluidHint')} />{/if}</label>
    {#if config.fluid.on}
      <div class="al-row">
        <label class="al-field al-field-narrow"><span class="al-label">{t('autoLoad.special.level')}</span>
          <QuantityInput bind:value={() => userComponent(2, config.fluid.levelZ, 'vector'), (v) => (config.fluid.levelZ = userComponent(2, v, 'vector'))} quantity="length" testid="al-fluid-level" wrap="al-unit-field" /></label>
        <label class="al-field al-field-narrow"><span class="al-label">γ</span>
          <QuantityInput bind:value={config.fluid.gamma} quantity="density" wrap="al-unit-field" /></label>
      </div>
      <label class="al-check"><input type="checkbox" bind:checked={config.fluid.insideOn} data-testid="al-fluid-inside" /> {t('autoLoad.special.fluidInside')}</label>
      {#if config.fluid.insideOn}
        <div class="al-row">
          <label class="al-field al-field-narrow"><span class="al-label">{axisName(0)}</span>
            <QuantityInput bind:value={() => userComponent(0, config.fluid.insideX, 'vector'), (v) => (config.fluid.insideX = userComponent(0, v, 'vector'))} quantity="length" testid="al-fluid-inside-x" wrap="al-unit-field" /></label>
          <label class="al-field al-field-narrow"><span class="al-label">{axisName(1)}</span>
            <QuantityInput bind:value={() => userComponent(1, config.fluid.insideY, 'vector'), (v) => (config.fluid.insideY = userComponent(1, v, 'vector'))} quantity="length" testid="al-fluid-inside-y" wrap="al-unit-field" /></label>
        </div>
      {/if}
    {/if}
  </div>
</div>
