<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { SEISMIC_DEFAULTS, type Importance, type NecSeismicInput, type PeriodStructure, type Region, type Soil, type Zone } from '../../../../lib/codes/ecuador/inputs';
  import { PERIOD, SYSTEMS, ZONES, ZONE_Z, necSpectrum } from '../../../../lib/codes/ecuador/nec-spectrum';

  let { value, onchange }: CodeInputProps<NecSeismicInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<NecSeismicInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const soil = $derived(v.soil ?? SEISMIC_DEFAULTS.soil);
  const REGIONS: Region[] = ['coast', 'sierra', 'east'];
  const SOILS: Soil[] = ['A', 'B', 'C', 'D', 'E', 'F'];
  const IMPORTANCES: Importance[] = [1, 1.3, 1.5];
  const STRUCTURES = Object.keys(PERIOD) as PeriodStructure[];
  const preview = $derived(v.zone && v.region && soil !== 'F' ? necSpectrum(v.zone, v.region, soil, v.zVI) : null);
</script>

<div class="al-sub" data-testid="nec-seismic-input">
  <span class="al-sub-title">{t('loads.nec.seismic.siteTitle')}</span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">{t('loads.nec.seismic.zone')}</span>
      <select value={v.zone ?? ''} onchange={(e) => set({ zone: (e.currentTarget.value || undefined) as Zone | undefined })} data-testid="nec-zone">
        <option value="">—</option>
        {#each ZONES as z (z)}<option value={z}>{z} · Z = {z === 'VI' ? '≥ ' : ''}{ZONE_Z[z]}</option>{/each}
      </select></label>
    {#if v.zone === 'VI'}
      <label class="al-field"><span class="al-label">Z</span>
        <input type="number" min="0.5" step="0.01" value={v.zVI ?? ''} placeholder="0.50" oninput={(e) => set({ zVI: num(e) })} data-testid="nec-zvi" /></label>
    {/if}
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nec.seismic.regionLabel')}</span>
      <select value={v.region ?? ''} onchange={(e) => set({ region: (e.currentTarget.value || undefined) as Region | undefined })} data-testid="nec-region">
        <option value="">—</option>
        {#each REGIONS as r (r)}<option value={r}>{t(`loads.nec.seismic.region.${r}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">{t('loads.nec.seismic.soil')}</span>
      <select value={soil} onchange={(e) => set({ soil: e.currentTarget.value as Soil })} data-testid="nec-soil">
        {#each SOILS as s (s)}<option value={s}>{s}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nec.seismic.importance')}</span>
      <select value={String(v.importance ?? SEISMIC_DEFAULTS.importance)} onchange={(e) => set({ importance: Number(e.currentTarget.value) as Importance })} data-testid="nec-importance">
        {#each IMPORTANCES as i (i)}<option value={String(i)}>I = {i} · {t(`loads.nec.seismic.importance${String(i).replace('.', '')}`)}</option>{/each}
      </select></label>
  </div>
  {#if !v.zone || !v.region}<p class="pk-warn" data-testid="nec-seismic-missing">{t(!v.zone ? 'loads.nec.seismic.blocked.zone' : 'loads.nec.seismic.blocked.region')}</p>{/if}
  {#if soil === 'F'}<p class="pk-warn">{t('loads.nec.seismic.blocked.soilF')}</p>{/if}
  {#if preview}
    <p class="pk-hint" data-testid="nec-seismic-preview">{tp('loads.nec.seismic.preview', {
      fa: preview.fa, fd: preview.fd, fs: preview.fs, eta: preview.eta, tc: preview.tc.toFixed(3), plateau: (preview.eta * preview.z * preview.fa).toFixed(3) })}</p>
  {/if}
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.nec.seismic.systemTitle')}<InfoTip text={t('loads.nec.seismic.periodHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nec.seismic.systemLabel')}</span>
      <select value={v.system ?? SEISMIC_DEFAULTS.system} onchange={(e) => set({ system: e.currentTarget.value })} data-testid="nec-system">
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R = {s.r} · {t(`loads.nec.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nec.seismic.systemY')}</span>
      <select value={v.systemY ?? ''} onchange={(e) => set({ systemY: e.currentTarget.value || undefined })} data-testid="nec-system-y">
        <option value="">{t('loads.tr.seismic.sameSystem')}</option>
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R = {s.r} · {t(`loads.nec.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nec.seismic.structure')}</span>
      <select value={v.structure ?? SEISMIC_DEFAULTS.structure} onchange={(e) => set({ structure: e.currentTarget.value as PeriodStructure })} data-testid="nec-structure">
        {#each STRUCTURES as s (s)}<option value={s}>Ct = {PERIOD[s].ct}, α = {PERIOD[s].alpha} · {t(`loads.nec.seismic.structure.${s}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">{t('loads.nec.seismic.tp')}</span>
      <input type="number" min="0" step="0.01" value={v.tp ?? ''} oninput={(e) => set({ tp: num(e) })} data-testid="nec-tp" /></label>
    <label class="al-field"><span class="al-label">φ<sub>P</sub></span>
      <input type="number" min="0" max="1" step="0.05" value={v.phiP ?? ''} placeholder="1" oninput={(e) => set({ phiP: num(e) })} data-testid="nec-phip" /></label>
    <label class="al-field"><span class="al-label">φ<sub>E</sub></span>
      <input type="number" min="0" max="1" step="0.05" value={v.phiE ?? ''} placeholder="1" oninput={(e) => set({ phiE: num(e) })} data-testid="nec-phie" /></label>
  </div>
  <p class="pk-hint" data-testid="nec-ecc">{t('loads.nec.seismic.eccentricity')}</p>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="nec-seismic-x" />{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="nec-seismic-y" />{axisName(1)}</label>
  </div>
</div>
