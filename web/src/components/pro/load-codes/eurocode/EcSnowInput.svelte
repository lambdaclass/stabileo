<script lang="ts">
  import UnitInput from '../../../UnitInput.svelte';
  import { fmtAt, headed, unitQ } from '../../../../lib/store/display-units.svelte';
  import QuantityInput from '../../loads/QuantityInput.svelte';
  import InfoTip from '../../../InfoTip.svelte';
  import { t } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import { SNOW_DEFAULTS, type EcSnowInput, type SnowExposure, type UkSnowInput } from '../../../../lib/codes/eurocode/inputs';
  import { snowCoefficients, ukGroundSnow } from '../../../../lib/codes/eurocode/snow';

  type Value = EcSnowInput & UkSnowInput;
  let { value, onchange, uk = false }: CodeInputProps<Value> & { uk?: boolean } = $props();
  const v = $derived<Value>({ ...SNOW_DEFAULTS, ...(value ?? {}) });
  const ukSk = $derived(uk && v.zone! > 0 && v.altitude !== undefined ? ukGroundSnow(v.zone!, v.altitude) : null);

  const coefficients = (exposure: SnowExposure) => snowCoefficients(uk ? 'uk' : 'eurocode', exposure, v.ct ?? SNOW_DEFAULTS.ct);
  function set<K extends keyof Value>(k: K, x: Value[K]) { onchange({ ...(value ?? {}), [k]: x }); }
  const num = (e: Event) => {
    const n = parseFloat((e.currentTarget as HTMLInputElement).value.replace(',', '.'));
    return Number.isFinite(n) ? n : undefined;
  };
</script>

<div class="ec-form" data-testid={uk ? 'ec-snow-uk' : 'ec-snow'}>
  <div class="ec-grid">
    {#if uk}
      <label class="ec-field"><span class="pk-label">{t('loads.ec.ui.snowZone')}</span>
        <input type="number" step="0.5" min="1" value={v.zone ?? ''} oninput={(e) => set('zone', num(e))} data-testid="ec-snow-zone" /></label>
    {:else}
      <label class="ec-field"><span class="pk-label">s<sub>k</sub> </span>
        <QuantityInput nullable bind:value={() => v.sk ?? null, (n) => set('sk', n ?? undefined)} quantity="areaLoad" min={0} testid="ec-snow-sk" wrap="al-unit-field" /></label>
    {/if}
    <label class="ec-field"><span class="pk-label">{headed(t('loads.ec.ui.altitude'), unitQ('length'))}<InfoTip text={t('loads.ec.ui.snowHint')} /></span>
      <UnitInput value={v.altitude ?? NaN} qty="length" unit={false} live onchange={(n) => set('altitude', n)} onempty={() => set('altitude', undefined)} testid="ec-snow-altitude" /></label>
    <label class="ec-field"><span class="pk-label">C<sub>t</sub></span>
      <input type="number" step="0.05" min="0" disabled={uk} value={coefficients(v.exposure ?? SNOW_DEFAULTS.exposure).ct} oninput={(e) => set('ct', num(e))} /></label>
  </div>
  <label class="ec-field"><span class="pk-label">{t('loads.ec.ui.snowExposure')}</span>
    <select disabled={uk} value={v.exposure} onchange={(e) => set('exposure', e.currentTarget.value as Value['exposure'])} data-testid="ec-snow-exposure">
      <option value="windswept">{t('loads.ec.exposure.windswept')} · Ce = {coefficients('windswept').ce.toFixed(1)}</option>
      <option value="normal">{t('loads.ec.exposure.normal')} · Ce = {coefficients('normal').ce.toFixed(1)}</option>
      <option value="sheltered">{t('loads.ec.exposure.sheltered')} · Ce = {coefficients('sheltered').ce.toFixed(1)}</option>
    </select></label>
  <label class="ec-field"><span class="pk-label">{t('loads.ec.ui.roofShape')}</span>
    <select value={v.roof} onchange={(e) => set('roof', e.currentTarget.value as Value['roof'])} data-testid="ec-snow-roof">
      <option value="duopitch">{t('loads.ec.snowRoof.duopitch')}</option>
      <option value="monopitch">{t('loads.ec.snowRoof.monopitch')}</option>
    </select></label>
  <label class="pk-check"><input type="checkbox" checked={v.slidingPrevented} onchange={(e) => set('slidingPrevented', e.currentTarget.checked)} />{t('loads.ec.ui.slidingPrevented')}</label>
  {#if uk}
    {#if ukSk !== null}<p class="pk-hint">s<sub>k</sub> = {fmtAt(ukSk, 'areaLoad', 3)} {unitQ('areaLoad')}</p>{:else}<p class="pk-warn">{t('loads.ec.blocked.ukSnow')}</p>{/if}
  {:else if !(v.sk! >= 0)}
    <p class="pk-warn">{t('loads.ec.blocked.sk')}</p>
  {/if}
</div>

<style>
  .ec-form { display: flex; flex-direction: column; gap: 0.45rem; }
  .ec-field { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
  .ec-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr)); gap: 0.4rem; }
</style>
