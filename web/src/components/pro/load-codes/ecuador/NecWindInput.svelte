<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { fmtAt, fmtBare, unitQ } from '../../../../lib/store/display-units.svelte';
  import QuantityInput from '../../loads/QuantityInput.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { WIND_DEFAULTS, type NecWindInput, type WindExposure } from '../../../../lib/codes/ecuador/inputs';
  import { MIN_SPEED, pressureKNm2, sigma } from '../../../../lib/codes/ecuador/nec-wind';

  let { value, onchange }: CodeInputProps<NecWindInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<NecWindInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const exposure = $derived(v.exposure ?? WIND_DEFAULTS.exposure);
  const speed = $derived(Math.max(v.speed ?? WIND_DEFAULTS.speed, MIN_SPEED));
  const refused = $derived(v.speed !== undefined && !(v.speed > 0));
  const EXPOSURES: WindExposure[] = ['A', 'B', 'C'];
  const heights = [5, 10, 20, 40, 80, 150] as const;
  const cf = $derived(WIND_DEFAULTS.windward + (v.leeward ?? WIND_DEFAULTS.leeward));
</script>

<div class="al-sub" data-testid="nec-wind-input">
  <span class="al-sub-title">{t('loads.nec.wind.title')}<InfoTip text={t('loads.nec.wind.hint')} /></span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">V</span>
      <QuantityInput nullable bind:value={() => v.speed ?? null, (n) => set({ speed: n ?? undefined })} quantity="speed" min={MIN_SPEED} placeholder={fmtBare(WIND_DEFAULTS.speed, 'speed', 2)} testid="nec-wind-speed" wrap="al-unit-field" /></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nec.wind.exposure')}</span>
      <select value={exposure} onchange={(e) => set({ exposure: e.currentTarget.value as WindExposure })} data-testid="nec-wind-exposure">
        {#each EXPOSURES as x (x)}<option value={x}>{x} · {t(`loads.nec.wind.exposure${x}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">ρ [kg/m³]</span>
      <input type="number" min="0" step="0.01" value={v.density ?? ''} placeholder={String(WIND_DEFAULTS.density)} oninput={(e) => set({ density: num(e) })} data-testid="nec-wind-density" /></label>
    <label class="al-field"><span class="al-label">c<sub>e</sub></span>
      <input type="number" min="0" step="0.05" value={v.ce ?? ''} placeholder={String(WIND_DEFAULTS.ce)} oninput={(e) => set({ ce: num(e) })} data-testid="nec-wind-ce" /></label>
    <label class="al-field"><span class="al-label">{t('loads.nec.wind.leeward')}</span>
      <input type="number" min="0" step="0.05" value={v.leeward ?? ''} placeholder={String(WIND_DEFAULTS.leeward)} oninput={(e) => set({ leeward: num(e) })} data-testid="nec-wind-leeward" /></label>
  </div>
  {#if refused}<p class="pk-warn" data-testid="nec-wind-refused">{t('loads.nec.wind.blocked.speed')}</p>
  {:else if v.speed !== undefined && v.speed < MIN_SPEED}<p class="pk-warn" data-testid="nec-wind-min">{tp('loads.nec.wind.minSpeed', { min: MIN_SPEED })}</p>{/if}
  {#if !refused}<table class="nec-bands" data-testid="nec-wind-bands">
    <thead><tr><th>z [{unitQ('length')}]</th><th>σ</th><th>q [{unitQ('areaLoad')}]</th></tr></thead>
    <tbody>{#each heights as z (z)}<tr><td>{fmtBare(z, 'length', 2)}</td><td>{sigma(exposure, z).toFixed(2)}</td><td>{fmtAt(pressureKNm2(speed, exposure, z, v.density ?? WIND_DEFAULTS.density, v.ce ?? WIND_DEFAULTS.ce), 'areaLoad', 3)}</td></tr>{/each}</tbody>
  </table>{/if}
  <p class="pk-hint" data-testid="nec-wind-cf">{tp('loads.nec.wind.cfSummary', { windward: WIND_DEFAULTS.windward, cf: cf.toFixed(2) })}</p>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="nec-wind-x" />±{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="nec-wind-y" />±{axisName(1)}</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .nec-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .nec-bands th, .nec-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .nec-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
