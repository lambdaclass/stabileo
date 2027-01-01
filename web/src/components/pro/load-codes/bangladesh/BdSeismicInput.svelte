<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { BD_ADAPTER, PERIOD_STRUCTURES, SEISMIC_DEFAULTS, SITE_CLASSES, ZONES, categoryOf, type BdBasisInput, type BdSeismicInput, type PeriodStructure, type SeismicZone, type SiteClass } from '../../../../lib/codes/bangladesh/inputs';
  import { IMPORTANCE, PERIOD, SITE, SYSTEMS, ZONE_Z, eta, seismicDesignCategory, zoneOf } from '../../../../lib/codes/bangladesh/bnbc-spectrum';
  import { place, seismicPlaces } from '../../../../lib/codes/bangladesh/places';
  import { seismicInputRefusal } from '../../../../lib/codes/bangladesh/bnbc-seismic';

  let { value, onchange, codeInputs }: CodeInputProps<BdSeismicInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<BdSeismicInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const site = $derived(v.site ?? SEISMIC_DEFAULTS.site);
  const category = $derived(categoryOf({ codeInputs }));
  const town = $derived(place(v.location));
  const zone = $derived(town?.z !== undefined ? zoneOf(town.z) : v.bnbcZone);
  const refusal = $derived(seismicInputRefusal(v, (codeInputs?.[BD_ADAPTER.basis] ?? {}) as BdBasisInput));
</script>

<div class="al-sub" data-testid="bd-seismic-input">
  <span class="al-sub-title">{t('loads.bd.seismic.siteTitle')}<InfoTip text={t('loads.bd.seismic.siteHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bd.seismic.town')}</span>
      <select value={v.location ?? ''} onchange={(e) => set({ location: e.currentTarget.value || undefined, bnbcZone: undefined })} data-testid="bd-seismic-town">
        <option value="">—</option>
        {#each seismicPlaces() as p (p.name)}<option value={p.name}>{p.name} · Z = {p.z}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">{t('loads.bd.seismic.zone')}</span>
      <select value={zone === undefined ? '' : String(zone)} disabled={town !== undefined} onchange={(e) => set({ bnbcZone: e.currentTarget.value ? (Number(e.currentTarget.value) as SeismicZone) : undefined })} data-testid="bd-seismic-zone">
        <option value="">—</option>
        {#each ZONES as z (z)}<option value={String(z)}>{z} · Z = {ZONE_Z[z]}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bd.seismic.site')}</span>
      <select value={site} onchange={(e) => set({ site: e.currentTarget.value as SiteClass })} data-testid="bd-seismic-site">
        {#each SITE_CLASSES as s (s)}<option value={s}>{s} · {t(`loads.bd.seismic.site.${s}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">ξ [%]</span>
      <input type="number" min="0" step="0.5" value={v.damping ?? ''} placeholder="5" oninput={(e) => set({ damping: num(e) })} data-testid="bd-seismic-damping" /></label>
  </div>
  {#if refusal}<p class="pk-warn" data-testid="bd-seismic-missing">{tp(refusal.key, refusal.params as Record<string, string | number>)}</p>
  {:else if zone !== undefined}<p class="pk-hint" data-testid="bd-seismic-preview">{tp('loads.bd.seismic.preview', { z: ZONE_Z[zone], i: IMPORTANCE[category], s: SITE[site].s, tb: SITE[site].tb, tc: SITE[site].tc, td: SITE[site].td, eta: eta(v.damping ?? SEISMIC_DEFAULTS.damping).toFixed(3), sdc: seismicDesignCategory(zone, site, category) })}</p>{/if}
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.bd.seismic.systemTitle')}<InfoTip text={t('loads.bd.seismic.periodHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bd.seismic.systemLabel')}</span>
      <select value={v.system ?? SEISMIC_DEFAULTS.system} onchange={(e) => set({ system: e.currentTarget.value })} data-testid="bd-seismic-system">
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R = {s.r} · {t(`loads.bd.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bd.seismic.systemY')}</span>
      <select value={v.systemY ?? ''} onchange={(e) => set({ systemY: e.currentTarget.value || undefined })} data-testid="bd-seismic-system-y">
        <option value="">{t('loads.tr.seismic.sameSystem')}</option>
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R = {s.r} · {t(`loads.bd.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bd.seismic.structure')}</span>
      <select value={v.structure ?? SEISMIC_DEFAULTS.structure} onchange={(e) => set({ structure: e.currentTarget.value as PeriodStructure })} data-testid="bd-seismic-structure">
        {#each PERIOD_STRUCTURES as s (s)}<option value={s}>Ct = {PERIOD[s].ct}, m = {PERIOD[s].m} · {t(`loads.bd.seismic.structure.${s}`)}</option>{/each}
      </select></label>
  </div>
  <p class="pk-hint" data-testid="bd-ecc">{t('loads.bd.seismic.eccentricity')}</p>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="bd-seismic-x" />{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="bd-seismic-y" />{axisName(1)}</label>
  </div>
</div>
