<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { fmtAt, fmtBare, unitQ } from '../../../../lib/store/display-units.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { CL_ADAPTER, CL_ENCLOSURES, CL_EXPOSURES, WIND_DEFAULTS, WIND_PLACES, categoryOf, windInputOf, type ClEnclosure, type ClWindInput, type WindPlace } from '../../../../lib/codes/chile/inputs';
  import { basicSpeed, speedMessage, velocityPressure, windInputRefusal, windSite } from '../../../../lib/codes/chile/nch432-wind';
  import type { Exposure } from '../../../../lib/codes/cirsoc102/wind';
  import Num from './ClNumber.svelte';

  let { value, onchange, codeInputs }: CodeInputProps<ClWindInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<ClWindInput>) => onchange({ ...v, ...patch });
  const read = $derived(windInputOf({ codeInputs: { ...codeInputs, [CL_ADAPTER.wind]: v } }));
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const place = $derived(v.place ?? WIND_DEFAULTS.place);
  const refusal = $derived(windInputRefusal(read));
  const speed = $derived(refusal ? undefined : basicSpeed(read));
  const said = $derived(speed && speedMessage(speed));
  const site = $derived(speed && windSite(read, categoryOf({ codeInputs }), speed));
  const heights = [5, 10, 20, 30, 50] as const;
</script>

<div class="al-sub" data-testid="cl-wind-input">
  <span class="al-sub-title">{t('loads.cl.wind.title')}<InfoTip text={t('loads.cl.wind.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.wind.place')}</span>
      <select value={place} onchange={(e) => set({ place: e.currentTarget.value as WindPlace })} data-testid="cl-wind-place">
        {#each WIND_PLACES as p (p)}<option value={p}>{t(`loads.cl.wind.place.${p}`)}</option>{/each}
      </select></label>
    {#if place === 'continent'}
      <Num label={t('loads.cl.latitude')} unit="°S" value={v.latitudeS} placeholder={read.latitudeS} onchange={(n) => set({ latitudeS: n === undefined ? n : Math.abs(n) })} testid="cl-wind-latitude" />
    {/if}
    {#if place === 'continent' || v.useKe}
      <Num label={t('loads.cl.altitude')} unit="m" value={v.altitudeM} placeholder={read.altitudeM} onchange={(altitudeM) => set({ altitudeM })} testid="cl-wind-altitude" />
    {/if}
    <Num label="V" unit="m/s" value={place === 'site' ? v.V : speed?.v} disabled={place !== 'site'} onchange={(V) => set({ V })} testid="cl-wind-speed" />
    <label class="al-field"><span class="al-label">{t('autoLoad.windExposure')}</span>
      <select value={v.exposure ?? WIND_DEFAULTS.exposure} onchange={(e) => set({ exposure: e.currentTarget.value as Exposure })} data-testid="cl-wind-exposure">
        {#each CL_EXPOSURES as x (x)}<option value={x}>{x} · {t(`loads.pk.wind.exposure.${x}`)}</option>{/each}
      </select></label>
    <Num label="K" sub="zt" value={v.kzt} placeholder={WIND_DEFAULTS.kzt} onchange={(kzt) => set({ kzt })} testid="cl-wind-kzt" />
    <label class="al-field al-field-wide"><span class="al-label">{t('autoLoad.windEnclosure')}</span>
      <select value={v.enclosure ?? WIND_DEFAULTS.enclosure} onchange={(e) => set({ enclosure: e.currentTarget.value as ClEnclosure })} data-testid="cl-wind-enclosure">
        {#each CL_ENCLOSURES as x (x)}<option value={x}>{t(`loads.cirsoc102.enclosure.${x}`)}</option>{/each}
      </select></label>
  </div>
  <label class="pk-check"><input type="checkbox" checked={v.useKe ?? false} onchange={(e) => set({ useKe: e.currentTarget.checked || undefined })} data-testid="cl-wind-ke" />{t('loads.cl.wind.useKe')}</label>
  {#if refusal || !site}<p class="pk-warn" data-testid="cl-wind-missing">{refusal ? tp(refusal.key, refusal.params as Record<string, string | number>) : t('loads.cl.wind.blocked.place')}</p>
  {:else}
    <p class="pk-hint" data-testid="cl-wind-preview">{said ? tp(said.key, said.params as Record<string, string | number>) : ''}</p>
    <table class="cl-bands" data-testid="cl-wind-bands">
      <thead><tr><th>z [{unitQ('length')}]</th><th>K<sub>d</sub> q<sub>z</sub> [{unitQ('areaLoad')}]</th></tr></thead>
      <tbody>{#each heights as z (z)}<tr><td>{fmtBare(z, 'length', 2)}</td><td>{fmtAt(velocityPressure(z, site) / 1000, 'areaLoad', 3)}</td></tr>{/each}</tbody>
    </table>
  {/if}
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="cl-wind-x" />±{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="cl-wind-y" />±{axisName(1)}</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .cl-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .cl-bands th, .cl-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .cl-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
