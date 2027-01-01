<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { PERIOD_STRUCTURES, SEISMIC_DEFAULTS, SOILS, categoryOf, type BoSeismicInput, type PeriodStructure, type Soil } from '../../../../lib/codes/bolivia/inputs';
  import { IMPORTANCE, SYSTEMS, boSpectrum, designCategory } from '../../../../lib/codes/bolivia/nbds-spectrum';
  import { DEPARTMENTS, townKey, townOf, townsOf } from '../../../../lib/codes/bolivia/nbds-towns';
  import Num from '../chile/ClNumber.svelte';

  let { value, onchange, codeInputs }: CodeInputProps<BoSeismicInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<BoSeismicInput>) => onchange({ ...v, ...patch });
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const soil = $derived(v.soil ?? SEISMIC_DEFAULTS.soil);
  const place = $derived(townOf(v.nbdsTown));
  let chosenDepartment = $state('');
  const department = $derived(place?.department ?? chosenDepartment);
  const s0 = $derived(place?.s0 ?? v.s0);
  const crowded = $derived(v.crowded === undefined ? '' : v.crowded ? 'yes' : 'no');
  const preview = $derived.by(() => {
    if (s0 === undefined || !(s0 > 0)) return null;
    const sp = boSpectrum(soil, s0);
    if (sp === 'soilStudy') return null;
    const category = categoryOf({ codeInputs });
    return { fa: sp.fa.toFixed(2), fv: sp.fv.toFixed(2), ts: sp.ts.toFixed(2), sa: (2.5 * sp.fa * s0 * (v.topography ?? SEISMIC_DEFAULTS.topography)).toFixed(3), ie: IMPORTANCE[category], sdc: designCategory(sp, category) };
  });
</script>

<div class="al-sub" data-testid="bo-seismic-input">
  <span class="al-sub-title">{t('loads.bo.seismic.siteTitle')}<InfoTip text={t('loads.bo.seismic.siteHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bo.seismic.department')}</span>
      <select value={department} onchange={(e) => { chosenDepartment = e.currentTarget.value; set({ nbdsTown: undefined }); }} data-testid="bo-department">
        <option value="">—</option>
        {#each DEPARTMENTS as d (d)}<option value={d}>{d}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bo.seismic.town')}</span>
      <select value={v.nbdsTown ?? ''} disabled={!department} onchange={(e) => { chosenDepartment = department; set({ nbdsTown: e.currentTarget.value || undefined, s0: undefined }); }} data-testid="bo-town">
        <option value="">—</option>
        {#each townsOf(department) as c (c)}<option value={townKey(department, c)}>{c}</option>{/each}
      </select></label>
    <Num label="S" sub="0" unit="g" value={s0} disabled={!!place} onchange={(n) => set({ s0: n })} testid="bo-s0" />
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bo.seismic.soil')}</span>
      <select value={soil} onchange={(e) => set({ soil: e.currentTarget.value as Soil })} data-testid="bo-soil">
        {#each SOILS as s (s)}<option value={s}>{s} · {t(`loads.bo.seismic.soil.${s}`)}</option>{/each}
      </select></label>
    <Num label="τ" hint={t('loads.bo.seismic.topographyHint')} value={v.topography} placeholder={SEISMIC_DEFAULTS.topography} onchange={(topography) => set({ topography })} testid="bo-topography" />
  </div>
  {#if soil === 'S5'}<p class="pk-warn" data-testid="bo-seismic-missing">{t('loads.bo.seismic.blocked.soilStudy')}</p>
  {:else if preview}<p class="pk-hint" data-testid="bo-seismic-preview">{tp('loads.bo.seismic.preview', preview)}</p>
  {:else}<p class="pk-warn" data-testid="bo-seismic-missing">{t('loads.bo.seismic.blocked.s0')}</p>{/if}
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.cl.seismic.systemTitle')}<InfoTip text={t('loads.bo.seismic.systemHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.seismic.systemLabel')}</span>
      <select value={v.system ?? SEISMIC_DEFAULTS.system} onchange={(e) => set({ system: e.currentTarget.value })} data-testid="bo-system">
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R = {s.r} · {t(s.label)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.seismic.systemY')}</span>
      <select value={v.systemY ?? ''} onchange={(e) => set({ systemY: e.currentTarget.value || undefined })} data-testid="bo-system-y">
        <option value="">{t('loads.tr.seismic.sameSystem')}</option>
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R = {s.r} · {t(s.label)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bo.seismic.structure')}</span>
      <select value={v.structure ?? SEISMIC_DEFAULTS.structure} onchange={(e) => set({ structure: e.currentTarget.value as PeriodStructure })} data-testid="bo-structure">
        {#each PERIOD_STRUCTURES as s (s)}<option value={s}>{t(`loads.bo.seismic.structure.${s}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bo.seismic.crowded')}</span>
      <select value={crowded} onchange={(e) => set({ crowded: e.currentTarget.value === '' ? undefined : e.currentTarget.value === 'yes' })} data-testid="bo-crowded">
        <option value="">{t('loads.cl.seismic.crowded.byUse')}</option>
        <option value="no">{t('loads.cl.seismic.crowded.no')}</option>
        <option value="yes">{t('loads.cl.seismic.crowded.yes')}</option>
      </select></label>
  </div>
  <label class="pk-check"><input type="checkbox" checked={v.regular ?? SEISMIC_DEFAULTS.regular} onchange={(e) => set({ regular: e.currentTarget.checked })} data-testid="bo-regular" />{t('loads.bo.seismic.regular')}</label>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="bo-seismic-x" />{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="bo-seismic-y" />{axisName(1)}</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>
