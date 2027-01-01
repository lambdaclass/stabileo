<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { fmtBare, unitQ } from '../../../../lib/store/display-units.svelte';
  import QuantityInput from '../../loads/QuantityInput.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { EXPOSURES, WIND_DEFAULTS, WIND_REGIONS, type Exposure, type NsrWindInput, type WindRegion } from '../../../../lib/codes/colombia/inputs';
  import { REGION_SPEED, UNSTUDIED_SPEED, kz } from '../../../../lib/codes/colombia/nsr-wind';

  let { value, onchange }: CodeInputProps<NsrWindInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<NsrWindInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const exposure = $derived(v.exposure ?? WIND_DEFAULTS.exposure);
  const speed = $derived(v.speed ?? (v.region ? REGION_SPEED[v.region] : UNSTUDIED_SPEED));
  const heights = [4.5, 9, 15, 30, 60, 120] as const;
</script>

<div class="al-sub" data-testid="nsr-wind-input">
  <span class="al-sub-title">{t('loads.nsr.wind.title')}<InfoTip text={t('loads.nsr.wind.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nsr.wind.region')}</span>
      <select value={v.region === undefined ? '' : String(v.region)} onchange={(e) => set({ region: e.currentTarget.value ? (Number(e.currentTarget.value) as WindRegion) : undefined })} data-testid="nsr-wind-region">
        <option value="">{tp('loads.nsr.wind.regionNone', { v: UNSTUDIED_SPEED })}</option>
        {#each WIND_REGIONS as r (r)}<option value={String(r)}>{r} · {fmtBare(REGION_SPEED[r] ?? 0, 'speed', 2)} {unitQ('speed')}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">V</span>
      <QuantityInput nullable bind:value={() => v.speed ?? null, (n) => set({ speed: n ?? undefined })} quantity="speed" min={0} placeholder={fmtBare(speed, 'speed', 2)} testid="nsr-wind-speed" wrap="al-unit-field" /></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nsr.wind.exposure')}</span>
      <select value={exposure} onchange={(e) => set({ exposure: e.currentTarget.value as Exposure })} data-testid="nsr-wind-exposure">
        {#each EXPOSURES as x (x)}<option value={x}>{x} · {t(`loads.nsr.wind.exposure${x}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">K<sub>zt</sub></span>
      <input type="number" min="1" step="0.05" value={v.kzt ?? ''} placeholder={String(WIND_DEFAULTS.kzt)} oninput={(e) => set({ kzt: num(e) })} data-testid="nsr-wind-kzt" /></label>
  </div>
  <table class="nsr-bands" data-testid="nsr-wind-bands">
    <thead><tr><th>z [{unitQ('length')}]</th><th>K<sub>z</sub></th></tr></thead>
    <tbody>{#each heights as z (z)}<tr><td>{fmtBare(z, 'length', 2)}</td><td>{kz(exposure, z).toFixed(2)}</td></tr>{/each}</tbody>
  </table>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="nsr-wind-x" />±{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="nsr-wind-y" />±{axisName(1)}</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .nsr-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .nsr-bands th, .nsr-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .nsr-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
