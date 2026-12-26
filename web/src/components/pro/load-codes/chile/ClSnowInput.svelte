<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { CL_ADAPTER, SNOW_DEFAULTS, SNOW_EXPOSURES, SNOW_ROOFS, SNOW_TERRAINS, SNOW_THERMALS, categoryOf, snowInputOf, type ClSnowInput, type SnowRoof } from '../../../../lib/codes/chile/inputs';
  import { siteSnow, snowInputRefusal } from '../../../../lib/codes/chile/nch431-snow';
  import { CE, CT, IMPORTANCE } from '../../../../lib/codes/chile/nch431-roof';
  import Num from './ClNumber.svelte';

  let { value, onchange, codeInputs }: CodeInputProps<ClSnowInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<ClSnowInput>) => onchange({ ...v, ...patch });
  const read = $derived(snowInputOf({ codeInputs: { ...codeInputs, [CL_ADAPTER.snow]: v } }));
  const refusal = $derived(snowInputRefusal(read));
  const preview = $derived.by(() => {
    const ground = siteSnow(read);
    if (refusal || 'refusal' in ground) return null;
    const ce = CE[read.terrain ?? SNOW_DEFAULTS.terrain][read.exposure ?? SNOW_DEFAULTS.exposure]!, ct = CT[read.thermal ?? SNOW_DEFAULTS.thermal];
    const i = IMPORTANCE[categoryOf({ codeInputs })];
    return { pg: ground.pg, ce, ct, i, pf: 0.7 * ce * ct * i * ground.pg };
  });
  const roof = $derived(v.roof ?? SNOW_DEFAULTS.roof);
</script>

<div class="al-sub" data-testid="cl-snow-input">
  <span class="al-sub-title">{t('loads.cl.snow.title')}<InfoTip text={t('loads.cl.snow.hint')} /></span>
  <div class="al-grid">
    <Num label={t('loads.cl.latitude')} unit="°S" value={v.latitudeS} placeholder={read.latitudeS} onchange={(n) => set({ latitudeS: n === undefined ? n : Math.abs(n) })} testid="cl-snow-latitude" />
    <Num label={t('loads.cl.altitude')} unit="m" value={v.altitudeM} placeholder={read.altitudeM} onchange={(altitudeM) => set({ altitudeM })} testid="cl-snow-altitude" />
    <Num label="p" sub="g" unit="kN/m²" hint={t('loads.cl.snow.siteHint')} value={v.pg} placeholder={preview?.pg} onchange={(pg) => set({ pg })} testid="cl-snow-pg" />
  </div>
  <label class="pk-check"><input type="checkbox" checked={v.coast ?? false} onchange={(e) => set({ coast: e.currentTarget.checked || undefined })} data-testid="cl-snow-coast" />{t('loads.cl.snow.coast')}</label>
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.cl.snow.roofTitle')}<InfoTip text={t('loads.cl.snow.roofHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('autoLoad.snowRoofKind')}</span>
      <select value={roof} onchange={(e) => set({ roof: e.currentTarget.value as SnowRoof })} data-testid="cl-snow-roof">
        {#each SNOW_ROOFS as r (r)}<option value={r}>{t(r === 'pitched' ? 'loads.cl.snow.roof.pitched' : `autoLoad.snowRoofKind.${r}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.snow.terrain')}</span>
      <select value={v.terrain ?? SNOW_DEFAULTS.terrain} onchange={(e) => set({ terrain: e.currentTarget.value as ClSnowInput['terrain'] })} data-testid="cl-snow-terrain">
        {#each SNOW_TERRAINS as x (x)}<option value={x}>{x === 'aboveTreeline' ? t('loads.cl.snow.terrain.mountain') : x}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">{t('autoLoad.snowExposure')}</span>
      <select value={v.exposure ?? SNOW_DEFAULTS.exposure} onchange={(e) => set({ exposure: e.currentTarget.value as ClSnowInput['exposure'] })} data-testid="cl-snow-exposure">
        {#each SNOW_EXPOSURES as x (x)}<option value={x}>{t(`autoLoad.snowExposure.${x}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.snow.thermal')}</span>
      <select value={v.thermal ?? SNOW_DEFAULTS.thermal} onchange={(e) => set({ thermal: e.currentTarget.value as ClSnowInput['thermal'] })} data-testid="cl-snow-thermal">
        {#each SNOW_THERMALS as x (x)}<option value={x}>{t(`autoLoad.snowThermal.${x}`)}</option>{/each}
      </select></label>
  </div>
  <label class="pk-check"><input type="checkbox" checked={v.slippery ?? false} onchange={(e) => set({ slippery: e.currentTarget.checked || undefined })} data-testid="cl-snow-slippery" />{t('loads.cl.snow.slippery')}</label>
  {#if roof === 'pitched'}
    <label class="pk-check"><input type="checkbox" checked={v.simpleRafters ?? false} onchange={(e) => set({ simpleRafters: e.currentTarget.checked || undefined })} data-testid="cl-snow-rafters" />{t('loads.cl.snow.simpleRafters')}</label>
  {:else if roof === 'curved'}
    <label class="pk-check"><input type="checkbox" checked={v.abutting ?? false} onchange={(e) => set({ abutting: e.currentTarget.checked || undefined })} data-testid="cl-snow-abutting" />{t('loads.cl.snow.abutting')}</label>
  {/if}
  {#if refusal}<p class="pk-warn" data-testid="cl-snow-missing">{tp(refusal.key, refusal.params as Record<string, string | number>)}</p>
  {:else if preview}<p class="pk-hint" data-testid="cl-snow-preview">{preview.pg === 0 ? t('loads.cl.snow.derivation.none') : tp('loads.cl.snow.derivation.pf', { pg: preview.pg, ce: preview.ce, ct: preview.ct, i: preview.i, pf: preview.pf.toFixed(3) })}</p>{/if}
</div>
