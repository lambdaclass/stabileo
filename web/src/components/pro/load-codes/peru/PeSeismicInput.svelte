<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { SEISMIC_DEFAULTS, SEISMIC_EDITIONS, SOILS, ZONES, categoryOf, type PeSeismicInput, type PeriodStructure, type SeismicEdition, type Soil, type Zone } from '../../../../lib/codes/peru/inputs';
  import { E030_CLAUSES, editionOf } from '../../../../lib/codes/peru/e030-2018';
  import { CT, USE_FACTOR, ZONE_Z, site, systemsOf } from '../../../../lib/codes/peru/e030-spectrum';
  import { DEPARTMENTS, district, districtKey, districtsOf, provincesOf } from '../../../../lib/codes/peru/e030-districts';

  let { value, onchange, codeInputs }: CodeInputProps<PeSeismicInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<PeSeismicInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const soil = $derived(v.soil ?? SEISMIC_DEFAULTS.soil);
  const category = $derived(categoryOf({ codeInputs }));
  const STRUCTURES: PeriodStructure[] = ['frames', 'framesWithCores', 'walls'];
  const edition = $derived(editionOf(v.edition));
  const clauses = $derived(E030_CLAUSES[edition]);
  const systems = $derived(systemsOf(edition));
  const place = $derived(edition === '2018' ? undefined : district(v.district));
  let chosenDepartment = $state('');
  let chosenProvince = $state('');
  const department = $derived(place?.department ?? chosenDepartment);
  const province = $derived(place?.province ?? chosenProvince);
  const zone = $derived(place?.zone ?? v.zone);
  const st = $derived(zone === undefined ? null : site(zone, soil, v.vs30, edition));
</script>

<div class="al-sub" data-testid="pe-seismic-input">
  <span class="al-sub-title">{t('loads.pe.seismic.siteTitle')}<InfoTip text={t(edition === '2018' ? 'loads.pe.seismic.siteHint2018' : 'loads.pe.seismic.siteHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.pe.seismic.edition')}</span>
      <select value={edition} onchange={(e) => set({ edition: e.currentTarget.value as SeismicEdition, district: undefined, vs30: undefined, zone })} data-testid="pe-edition">
        {#each SEISMIC_EDITIONS as e (e)}<option value={e}>{t(`loads.pe.seismic.edition.${e}`)}</option>{/each}
      </select></label>
    {#if edition === '2026'}
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.pe.seismic.department')}</span>
      <select value={department} onchange={(e) => { chosenDepartment = e.currentTarget.value; chosenProvince = ''; set({ district: undefined }); }} data-testid="pe-department">
        <option value="">—</option>
        {#each DEPARTMENTS as d (d)}<option value={d}>{d}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.pe.seismic.province')}</span>
      <select value={province} disabled={!department} onchange={(e) => { chosenDepartment = department; chosenProvince = e.currentTarget.value; set({ district: undefined }); }} data-testid="pe-province">
        <option value="">—</option>
        {#each provincesOf(department) as p (p)}<option value={p}>{p}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.pe.seismic.district')}</span>
      <select value={v.district ?? ''} disabled={!province} onchange={(e) => set({ district: e.currentTarget.value || undefined })} data-testid="pe-district">
        <option value="">—</option>
        {#each districtsOf(department, province) as d (d)}<option value={districtKey(department, province, d)}>{d}</option>{/each}
      </select></label>
    {/if}
    <label class="al-field"><span class="al-label">{t('loads.pe.seismic.zone')}</span>
      <select value={zone === undefined ? '' : String(zone)} disabled={place !== undefined} onchange={(e) => set({ zone: e.currentTarget.value ? (Number(e.currentTarget.value) as Zone) : undefined })} data-testid="pe-zone">
        <option value="">—</option>
        {#each ZONES as z (z)}<option value={String(z)}>{z} · Z = {ZONE_Z[z]}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.pe.seismic.soil')}</span>
      <select value={soil} onchange={(e) => set({ soil: e.currentTarget.value as Soil, vs30: undefined })} data-testid="pe-soil">
        {#each SOILS as s (s)}<option value={s}>{s} · {t(`loads.pe.seismic.soil.${s}`)}</option>{/each}
      </select></label>
    {#if edition === '2026'}<label class="al-field"><span class="al-label">V̄<sub>s30</sub> [m/s]</span>
      <input type="number" min="0" step="10" value={v.vs30 ?? ''} disabled={soil !== 'S2' && soil !== 'S3'} oninput={(e) => set({ vs30: num(e) })} data-testid="pe-vs30" /></label>{/if}
  </div>
  {#if zone === undefined}<p class="pk-warn" data-testid="pe-seismic-missing">{t('loads.pe.seismic.blocked.zone')}</p>
  {:else if st === 'siteStudy'}<p class="pk-warn">{t(edition === '2018' ? 'loads.pe.seismic.blocked.siteStudy2018' : 'loads.pe.seismic.blocked.siteStudy')}</p>
  {:else if st === 'vs30Range'}<p class="pk-warn">{tp('loads.pe.seismic.blocked.vs30Range', { soil, vs30: v.vs30 ?? 0 })}</p>
  {:else if st}<p class="pk-hint" data-testid="pe-seismic-preview">{tp('loads.pe.seismic.preview', { z: ZONE_Z[zone!], u: USE_FACTOR[category], s: st.s.toFixed(2), tp: st.tp.toFixed(2), tl: st.tl.toFixed(2), zucs: (ZONE_Z[zone!] * USE_FACTOR[category] * 2.5 * st.s).toFixed(3) })}</p>{/if}
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.pe.seismic.systemTitle')}<InfoTip text={tp('loads.pe.seismic.periodHint', clauses)} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{tp('loads.pe.seismic.systemLabel', clauses)}</span>
      <select value={v.system ?? SEISMIC_DEFAULTS.system} onchange={(e) => set({ system: e.currentTarget.value })} data-testid="pe-system">
        {#each systems as s (s.key)}<option value={s.key}>R₀ = {s.r0} · {t(`loads.pe.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.pe.seismic.systemY')}</span>
      <select value={v.systemY ?? ''} onchange={(e) => set({ systemY: e.currentTarget.value || undefined })} data-testid="pe-system-y">
        <option value="">{t('loads.tr.seismic.sameSystem')}</option>
        {#each systems as s (s.key)}<option value={s.key}>R₀ = {s.r0} · {t(`loads.pe.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{tp('loads.pe.seismic.structure', clauses)}</span>
      <select value={v.structure ?? SEISMIC_DEFAULTS.structure} onchange={(e) => set({ structure: e.currentTarget.value as PeriodStructure })} data-testid="pe-structure">
        {#each STRUCTURES as s (s)}<option value={s}>CT = {CT[s]} · {t(`loads.pe.seismic.structure.${s}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">I<sub>a</sub></span>
      <input type="number" min="0" max="1" step="0.05" value={v.ia ?? ''} placeholder="1" oninput={(e) => set({ ia: num(e) })} data-testid="pe-ia" /></label>
    <label class="al-field"><span class="al-label">I<sub>p</sub></span>
      <input type="number" min="0" max="1" step="0.05" value={v.ip ?? ''} placeholder="1" oninput={(e) => set({ ip: num(e) })} data-testid="pe-ip" /></label>
  </div>
  <p class="pk-hint" data-testid="pe-ecc">{tp('loads.pe.seismic.eccentricity', clauses)}</p>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="pe-seismic-x" />{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="pe-seismic-y" />{axisName(1)}</label>
  </div>
</div>
