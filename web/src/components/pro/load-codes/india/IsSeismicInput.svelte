<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { IMPORTANCE_CLASSES, SEISMIC_DEFAULTS, SOIL_TYPES, ZONES, type ImportanceClass, type IsSeismicInput, type PeriodStructure, type SeismicZone, type SoilType } from '../../../../lib/codes/india/inputs';
  import { FRAME_K, IMPORTANCE, SYSTEMS, TOWNS, ZONE_FACTOR, cornerPeriod, townZone } from '../../../../lib/codes/india/is-spectrum';

  let { value, onchange }: CodeInputProps<IsSeismicInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<IsSeismicInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const zone = $derived(v.town !== undefined ? townZone(v.town) : v.seismicZone);
  const soil = $derived(v.soil ?? SEISMIC_DEFAULTS.soil);
  const importance = $derived(v.importance ?? SEISMIC_DEFAULTS.importance);
  const i = $derived(v.iGiven ?? IMPORTANCE[importance]);
  const iValid = $derived(v.iGiven === undefined || (v.iGiven >= IMPORTANCE[importance] && v.iGiven <= 3));
  const STRUCTURES: PeriodStructure[] = ['rcMrf', 'compositeMrf', 'steelMrf', 'other'];
  const permitted = (s: (typeof SYSTEMS)[number]) => !s.ductileOnly || zone === undefined || zone === 'II';
  const system = $derived(v.system ?? SEISMIC_DEFAULTS.system);
  const listed = (chosen: string | undefined) => SYSTEMS.filter((s) => permitted(s) || s.key === chosen);
  const refused = $derived([system, v.systemY].filter((k): k is string => k !== undefined && SYSTEMS.some((s) => s.key === k && !permitted(s))));
</script>

<div class="al-sub" data-testid="is-seismic-input">
  <span class="al-sub-title">{t('loads.is.seismic.siteTitle')}</span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.is.seismic.town')}</span>
      <select value={v.town ?? ''} onchange={(e) => set({ town: e.currentTarget.value || undefined })} data-testid="is-town">
        <option value="">—</option>
        {#each TOWNS as c (c)}<option value={c}>{c} · {townZone(c)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">{t('loads.is.seismic.zone')}</span>
      <select value={zone ?? ''} disabled={v.town !== undefined} onchange={(e) => set({ seismicZone: (e.currentTarget.value || undefined) as SeismicZone | undefined })} data-testid="is-zone">
        <option value="">—</option>
        {#each ZONES as z (z)}<option value={z}>{z} · Z = {ZONE_FACTOR[z]}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.is.seismic.soil')}</span>
      <select value={soil} onchange={(e) => set({ soil: e.currentTarget.value as SoilType })} data-testid="is-soil">
        {#each SOIL_TYPES as s (s)}<option value={s}>{s} · {t(`loads.is.seismic.soil.${s}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.is.seismic.importanceLabel')}</span>
      <select value={importance} onchange={(e) => set({ importance: e.currentTarget.value as ImportanceClass })} data-testid="is-importance">
        {#each IMPORTANCE_CLASSES as c (c)}<option value={c}>I = {IMPORTANCE[c]} · {t(`loads.is.seismic.importance.${c}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">{t('loads.is.seismic.iGiven')}</span>
      <input type="number" min={IMPORTANCE[importance]} step="0.1" value={v.iGiven ?? ''} placeholder={String(IMPORTANCE[importance])} oninput={(e) => set({ iGiven: num(e) })} data-testid="is-i" /></label>
  </div>
  {#if v.town !== undefined && zone === undefined}<p class="pk-warn" data-testid="is-seismic-town">{tp('loads.is.seismic.blocked.town', { town: v.town })}</p>
  {:else if zone === undefined}<p class="pk-warn" data-testid="is-seismic-missing">{t('loads.is.seismic.blocked.zone')}</p>
  {:else if !iValid}<p class="pk-warn" data-testid="is-seismic-importance">{tp('loads.is.seismic.blocked.importance', { min: IMPORTANCE[importance] })}</p>
  {:else}<p class="pk-hint" data-testid="is-seismic-preview">{tp('loads.is.seismic.preview', { zone, z: ZONE_FACTOR[zone], tc: cornerPeriod(soil), i, plateau: ((ZONE_FACTOR[zone] / 2) * 2.5 * i).toFixed(3) })}</p>{/if}
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.is.seismic.systemTitle')}<InfoTip text={t('loads.is.seismic.periodHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.is.seismic.systemLabel')}</span>
      <select value={system} onchange={(e) => set({ system: e.currentTarget.value })} data-testid="is-system">
        {#each listed(system) as s (s.key)}<option value={s.key}>R = {s.r} · {t(`loads.is.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.is.seismic.systemY')}</span>
      <select value={v.systemY ?? ''} onchange={(e) => set({ systemY: e.currentTarget.value || undefined })} data-testid="is-system-y">
        <option value="">{t('loads.tr.seismic.sameSystem')}</option>
        {#each listed(v.systemY) as s (s.key)}<option value={s.key}>R = {s.r} · {t(`loads.is.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.is.seismic.structure')}</span>
      <select value={v.structure ?? SEISMIC_DEFAULTS.structure} onchange={(e) => set({ structure: e.currentTarget.value as PeriodStructure })} data-testid="is-structure">
        {#each STRUCTURES as s (s)}<option value={s}>{s === 'other' ? 'Ta = 0.09 h/√d' : `Ta = ${FRAME_K[s]} h^0.75`} · {t(`loads.is.seismic.structure.${s}`)}</option>{/each}
      </select></label>
  </div>
  {#each refused as k (k)}<p class="pk-warn" data-testid="is-system-refused">{tp('loads.is.seismic.blocked.ductile', { system: t(`loads.is.seismic.system.${k}`), zone: zone ?? '' })}</p>{/each}
  <p class="pk-hint" data-testid="is-ecc">{t('loads.is.seismic.eccentricity')}</p>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="is-seismic-x" />{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="is-seismic-y" />{axisName(1)}</label>
  </div>
</div>
