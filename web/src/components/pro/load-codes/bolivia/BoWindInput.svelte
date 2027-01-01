<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { fmtAt, fmtBare, unitQ } from '../../../../lib/store/display-units.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { BO_ENCLOSURES, BO_EXPOSURES, WIND_DEFAULTS, categoryOf, type BoEnclosure, type BoWindInput } from '../../../../lib/codes/bolivia/inputs';
  import { CITIES, basicSpeed, velocityPressure, windInputRefusal, windSite } from '../../../../lib/codes/bolivia/nb-wind';
  import type { Exposure } from '../../../../lib/codes/cirsoc102/wind';
  import Num from '../chile/ClNumber.svelte';

  let { value, onchange, codeInputs }: CodeInputProps<BoWindInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<BoWindInput>) => onchange({ ...v, ...patch });
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const refusal = $derived(windInputRefusal(v));
  const site = $derived(refusal ? undefined : windSite(v, categoryOf({ codeInputs })));
  const heights = [5, 10, 20, 30, 50] as const;
</script>

<div class="al-sub" data-testid="bo-wind-input">
  <span class="al-sub-title">{t('loads.bo.wind.title')}<InfoTip text={t('loads.bo.wind.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bo.wind.city')}</span>
      <select value={v.windCity ?? ''} onchange={(e) => set({ windCity: e.currentTarget.value || undefined })} data-testid="bo-wind-city">
        <option value="">{t('loads.bo.wind.otherPlace')}</option>
        {#each CITIES as c (c)}<option value={c}>{c}</option>{/each}
      </select></label>
    <Num label="V" unit="m/s" value={v.windCity === undefined ? v.V : basicSpeed(v)} disabled={v.windCity !== undefined} onchange={(V) => set({ V })} testid="bo-wind-speed" />
    <label class="al-field"><span class="al-label">{t('autoLoad.windExposure')}</span>
      <select value={v.exposure ?? WIND_DEFAULTS.exposure} onchange={(e) => set({ exposure: e.currentTarget.value as Exposure })} data-testid="bo-wind-exposure">
        {#each BO_EXPOSURES as x (x)}<option value={x}>{x} · {t(`loads.pk.wind.exposure.${x}`)}</option>{/each}
      </select></label>
    <Num label="K" sub="zt" value={v.kzt} placeholder={WIND_DEFAULTS.kzt} onchange={(kzt) => set({ kzt })} testid="bo-wind-kzt" />
    <label class="al-field al-field-wide"><span class="al-label">{t('autoLoad.windEnclosure')}</span>
      <select value={v.enclosure ?? WIND_DEFAULTS.enclosure} onchange={(e) => set({ enclosure: e.currentTarget.value as BoEnclosure })} data-testid="bo-wind-enclosure">
        {#each BO_ENCLOSURES as x (x)}<option value={x}>{t(`loads.cirsoc102.enclosure.${x}`)}</option>{/each}
      </select></label>
  </div>
  {#if refusal}<p class="pk-warn" data-testid="bo-wind-missing">{tp(refusal.key, refusal.params as Record<string, string | number>)}</p>
  {:else if site}
    <table class="bo-bands" data-testid="bo-wind-bands">
      <thead><tr><th>z [{unitQ('length')}]</th><th>q<sub>z</sub> [{unitQ('areaLoad')}]</th></tr></thead>
      <tbody>{#each heights as z (z)}<tr><td>{fmtBare(z, 'length', 2)}</td><td>{fmtAt(velocityPressure(z, site) / 1000, 'areaLoad', 3)}</td></tr>{/each}</tbody>
    </table>
  {/if}
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="bo-wind-x" />±{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="bo-wind-y" />±{axisName(1)}</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .bo-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .bo-bands th, .bo-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .bo-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
