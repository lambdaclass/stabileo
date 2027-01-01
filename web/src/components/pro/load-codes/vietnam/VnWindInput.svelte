<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { fmtAt, fmtBare, unitQ } from '../../../../lib/store/display-units.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { VN_ENCLOSURES, VN_TERRAINS, WIND_DEFAULTS, WIND_STRUCTURES, type VnEnclosure, type VnTerrain, type VnWindInput, type WindStructure } from '../../../../lib/codes/vietnam/inputs';
  import { basicPressure, gustSpeed, kz, windInputRefusal, windSite } from '../../../../lib/codes/vietnam/tcvn-wind';
  import { windPlaceOf, windPlacesOf } from '../../../../lib/codes/vietnam/places';
  import Num from '../chile/ClNumber.svelte';
  import Place from './VnPlace.svelte';

  let { value, onchange }: CodeInputProps<VnWindInput> = $props();
  const v = $derived(value ?? {});
  const set = (patch: Partial<VnWindInput>) => onchange({ ...v, ...patch });
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const place = $derived(windPlaceOf(v.windPlace));
  const refusal = $derived(windInputRefusal(v));
  const site = $derived(refusal ? undefined : windSite(v));
  const heights = [5, 10, 20, 50, 100] as const;
</script>

<div class="al-sub" data-testid="vn-wind-input">
  <span class="al-sub-title">{t('loads.vn.wind.title')}<InfoTip text={t('loads.vn.wind.hint')} /></span>
  <div class="al-grid">
    <Place value={v.windPlace} placesOf={windPlacesOf} testid="vn-wind" onpick={(windPlace) => set(windPlace ? { windPlace, w0: undefined, v3s50: undefined } : { windPlace })} />
    <Num label="W" sub="0" unit="kN/m²" value={place ? place.w0 : basicPressure(v)} disabled={!!place} onchange={(w0) => set({ w0 })} testid="vn-wind-w0" />
    <Num label="V" sub="3s,50" unit="m/s" hint={t('loads.vn.wind.gustSpeedHint')} value={gustSpeed(v)} disabled={!!place} onchange={(v3s50) => set({ v3s50 })} testid="vn-wind-v3s50" />
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.vn.wind.terrain')}</span>
      <select value={v.vnTerrain ?? WIND_DEFAULTS.vnTerrain} onchange={(e) => set({ vnTerrain: e.currentTarget.value as VnTerrain })} data-testid="vn-wind-terrain">
        {#each VN_TERRAINS as x (x)}<option value={x}>{x} · {t(`loads.vn.wind.terrain.${x}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('autoLoad.windEnclosure')}</span>
      <select value={v.enclosure ?? WIND_DEFAULTS.enclosure} onchange={(e) => set({ enclosure: e.currentTarget.value as VnEnclosure })} data-testid="vn-wind-enclosure">
        {#each VN_ENCLOSURES as x (x)}<option value={x}>{t(`loads.cirsoc102.enclosure.${x}`)}</option>{/each}
      </select></label>
  </div>
  {#if refusal}<p class="pk-warn" data-testid="vn-wind-missing">{tp(refusal.key, refusal.params as Record<string, string | number>)}</p>
  {:else if site}
    <table class="vn-bands" data-testid="vn-wind-bands">
      <thead><tr><th>z<sub>e</sub> [{unitQ('length')}]</th><th>k(z<sub>e</sub>)</th><th>W<sub>3s,10</sub> k [{unitQ('areaLoad')}]</th></tr></thead>
      <tbody>{#each heights as z (z)}<tr><td>{fmtBare(z, 'length', 2)}</td><td>{kz(z, site.terrain).toFixed(2)}</td><td>{fmtAt(site.w310 * kz(z, site.terrain), 'areaLoad', 3)}</td></tr>{/each}</tbody>
    </table>
  {/if}
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.vn.wind.gustTitle')}<InfoTip text={t('loads.vn.wind.gustHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.vn.wind.structure')}</span>
      <select value={v.windStructure ?? WIND_DEFAULTS.windStructure} onchange={(e) => set({ windStructure: e.currentTarget.value as WindStructure })} data-testid="vn-wind-structure">
        {#each WIND_STRUCTURES as x (x)}<option value={x}>{t(`loads.vn.wind.structure.${x}`)}</option>{/each}
      </select></label>
    <Num label="T" sub="1,{axisName(0)}" unit="s" value={v.windT1x} onchange={(windT1x) => set({ windT1x })} testid="vn-wind-t1x" />
    <Num label="T" sub="1,{axisName(1)}" unit="s" value={v.windT1y} onchange={(windT1y) => set({ windT1y })} testid="vn-wind-t1y" />
  </div>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="vn-wind-x" />±{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="vn-wind-y" />±{axisName(1)}</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .vn-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .vn-bands th, .vn-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .vn-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
