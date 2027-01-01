<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { SEISMIC_DEFAULTS, categoryOf, type ClSeismicInput } from '../../../../lib/codes/chile/inputs';
  import { IMPORTANCE, SITE, SYSTEMS, ZONE_A0, findSystem, seismicCoefficient } from '../../../../lib/codes/chile/nch433-spectrum';
  import { comuna } from '../../../../lib/codes/chile/nch433-comunas';
  import Num from './ClNumber.svelte';
  import ClSite from './ClSite.svelte';

  let { value, onchange, codeInputs }: CodeInputProps<ClSeismicInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<ClSeismicInput>) => onchange({ ...v, ...patch });
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const site = $derived(v.site ?? SEISMIC_DEFAULTS.site);
  const place = $derived(comuna(v.comuna));
  const zone = $derived(place?.zone ?? v.nchZone);
  const i = $derived(IMPORTANCE[categoryOf({ codeInputs })]);
  const crowded = $derived(v.crowded === undefined ? '' : v.crowded ? 'yes' : 'no');
  const preview = $derived.by(() => {
    if (zone === undefined || !Object.hasOwn(ZONE_A0, String(zone)) || site === 'F' || !Object.hasOwn(SITE, site)) return null;
    const of = (key: string | undefined, period: number | undefined) => {
      const s = findSystem(key ?? SEISMIC_DEFAULTS.system);
      return s && i * seismicCoefficient({ r: s.r, site: SITE[site], a0: ZONE_A0[zone], t: period !== undefined && period > 0 ? period : undefined }).c;
    };
    const x = of(v.system, v.tx), y = of(v.systemY ?? v.system, v.ty);
    return x === undefined || y === undefined ? null : { a0: ZONE_A0[zone], s: SITE[site].s, i, x: x.toFixed(4), y: y.toFixed(4) };
  });
</script>

<div class="al-sub" data-testid="cl-seismic-input">
  <ClSite value={v} {site} hint={t('loads.cl.seismic.siteHint')} symbol="A₀" accelerations={ZONE_A0} onchange={set} prefix="cl" />
  {#if zone === undefined}<p class="pk-warn" data-testid="cl-seismic-missing">{t('loads.cl.seismic.blocked.zone')}</p>
  {:else if site === 'F'}<p class="pk-warn">{t('loads.cl.seismic.blocked.siteStudy')}</p>
  {:else if preview}<p class="pk-hint" data-testid="cl-seismic-preview">{tp('loads.cl.seismic.preview', preview)}</p>{/if}
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.cl.seismic.systemTitle')}<InfoTip text={t('loads.cl.seismic.systemHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.seismic.systemLabel')}</span>
      <select value={v.system ?? SEISMIC_DEFAULTS.system} onchange={(e) => set({ system: e.currentTarget.value })} data-testid="cl-system">
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R = {s.r} · {t(`loads.cl.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.seismic.systemY')}</span>
      <select value={v.systemY ?? ''} onchange={(e) => set({ systemY: e.currentTarget.value || undefined })} data-testid="cl-system-y">
        <option value="">{t('loads.tr.seismic.sameSystem')}</option>
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R = {s.r} · {t(`loads.cl.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <Num label="T*" sub="x" unit="s" hint={t('loads.cl.seismic.periodHint')} value={v.tx} onchange={(tx) => set({ tx })} testid="cl-tx" />
    <Num label="T*" sub="y" unit="s" value={v.ty} onchange={(ty) => set({ ty })} testid="cl-ty" />
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.seismic.crowded')}</span>
      <select value={crowded} onchange={(e) => set({ crowded: e.currentTarget.value === '' ? undefined : e.currentTarget.value === 'yes' })} data-testid="cl-crowded">
        <option value="">{t('loads.cl.seismic.crowded.byUse')}</option>
        <option value="no">{t('loads.cl.seismic.crowded.no')}</option>
        <option value="yes">{t('loads.cl.seismic.crowded.yes')}</option>
      </select></label>
  </div>
  <label class="pk-check"><input type="checkbox" checked={v.diaphragm ?? false} onchange={(e) => set({ diaphragm: e.currentTarget.checked || undefined })} data-testid="cl-diaphragm" />{t('loads.cl.seismic.oneStorey')}</label>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="cl-seismic-x" />{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="cl-seismic-y" />{axisName(1)}</label>
  </div>
</div>
