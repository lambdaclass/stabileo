<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { PK_ENCLOSURES, PK_EXPOSURES, WIND_DEFAULTS, WIND_REGIONS, type PkWindInput, type WindRegion } from '../../../../lib/codes/pakistan/inputs';
  import { basicSpeed, groundElevationKe, velocityPressure, windInputRefusal } from '../../../../lib/codes/pakistan/bcp-wind';
  import type { Enclosure, Exposure } from '../../../../lib/codes/cirsoc102/wind';

  let { value, onchange }: CodeInputProps<PkWindInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<PkWindInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const region = $derived(v.speedRegion ?? WIND_DEFAULTS.region);
  const refusal = $derived(windInputRefusal(v));
  const speed = $derived(refusal ? undefined : basicSpeed(v));
  const exposure = $derived(v.exposure ?? WIND_DEFAULTS.exposure);
  const ke = $derived(v.groundElevationM !== undefined ? groundElevationKe(v.groundElevationM) : 1);
  const heights = [5, 10, 20, 30, 50] as const;
</script>

<div class="al-sub" data-testid="pk-wind-input">
  <span class="al-sub-title">{t('loads.pk.wind.title')}<InfoTip text={t('loads.pk.wind.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.pk.wind.region')}</span>
      <select value={region} onchange={(e) => set({ speedRegion: e.currentTarget.value as WindRegion })} data-testid="pk-wind-region">
        {#each WIND_REGIONS as r (r)}<option value={r}>{t(`loads.pk.wind.region.${r}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">V [m/s]</span>
      <input type="number" min="0" step="0.1" value={region === 'site' ? (v.V ?? '') : (speed ? speed.v.toFixed(1) : '')} disabled={region !== 'site'} oninput={(e) => set({ V: num(e) })} data-testid="pk-wind-speed" /></label>
    <label class="al-field"><span class="al-label">{t('autoLoad.windExposure')}</span>
      <select value={exposure} onchange={(e) => set({ exposure: e.currentTarget.value as Exposure })} data-testid="pk-wind-exposure">
        {#each PK_EXPOSURES as x (x)}<option value={x}>{x} · {t(`loads.pk.wind.exposure.${x}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">K<sub>zt</sub></span>
      <input type="number" min="1" step="0.01" value={v.kzt ?? ''} placeholder="1" oninput={(e) => set({ kzt: num(e) })} data-testid="pk-wind-kzt" /></label>
    <label class="al-field"><span class="al-label">{t('loads.asce7.ui.groundElevation')} [m]</span>
      <input type="number" min="0" step="10" value={v.groundElevationM ?? ''} placeholder="0" oninput={(e) => set({ groundElevationM: num(e) })} data-testid="pk-wind-elevation" /></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('autoLoad.windEnclosure')}</span>
      <select value={v.enclosure ?? WIND_DEFAULTS.enclosure} onchange={(e) => set({ enclosure: e.currentTarget.value as Enclosure })} data-testid="pk-wind-enclosure">
        {#each PK_ENCLOSURES as x (x)}<option value={x}>{t(`loads.cirsoc102.enclosure.${x}`)}</option>{/each}
      </select></label>
  </div>
  {#if refusal || !speed}<p class="pk-warn" data-testid="pk-wind-missing">{refusal ? tp(refusal.key, refusal.params as Record<string, string | number>) : t('loads.pk.wind.blocked.speed')}</p>
  {:else}
    <table class="pk-bands" data-testid="pk-wind-bands">
      <thead><tr><th>z [m]</th><th>q<sub>z</sub> [kN/m²]</th></tr></thead>
      <tbody>{#each heights as z (z)}<tr><td>{z}</td><td>{(velocityPressure(z, { V: speed.v, exposure, kzt: v.kzt ?? WIND_DEFAULTS.kzt, ke }) / 1000).toFixed(3)}</td></tr>{/each}</tbody>
    </table>
    <p class="pk-hint">{tp('loads.pk.wind.preview', { v: speed.v.toFixed(1), ke: ke.toFixed(3) })}</p>
  {/if}
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="pk-wind-x" />±X</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="pk-wind-y" />±Y</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .pk-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .pk-bands th, .pk-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .pk-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
