<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { SEISMIC_DEFAULTS, type NbrSeismicInput, type PeriodStructure, type SiteClass, type UseCategory } from '../../../../lib/codes/brazil/inputs';
  import { IMPORTANCE, PERIOD, SYSTEMS, nbrSpectrum, zoneOf } from '../../../../lib/codes/brazil/nbr-spectrum';

  let { value, onchange }: CodeInputProps<NbrSeismicInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<NbrSeismicInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const site = $derived(v.site ?? SEISMIC_DEFAULTS.site);
  const SITES: SiteClass[] = ['A', 'B', 'C', 'D', 'E', 'F'];
  const USES: UseCategory[] = ['I', 'II', 'III'];
  const STRUCTURES = Object.keys(PERIOD) as PeriodStructure[];
  const agOk = $derived(v.ag !== undefined && v.ag > 0 && v.ag <= 0.15);
  const zone = $derived(agOk ? zoneOf(v.ag!) : null);
  const preview = $derived(agOk && site !== 'F' && zone !== null && zone >= 2 ? nbrSpectrum(v.ag!, site) : null);
</script>

<div class="al-sub" data-testid="nbr-seismic-input">
  <span class="al-sub-title">{t('loads.nbr.seismic.siteTitle')}</span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">a<sub>g</sub> [g]</span>
      <input type="number" min="0" max="0.15" step="0.005" value={v.ag ?? ''} oninput={(e) => set({ ag: num(e) })} data-testid="nbr-ag" /></label>
    <label class="al-field"><span class="al-label">{t('loads.nbr.seismic.site')}</span>
      <select value={site} onchange={(e) => set({ site: e.currentTarget.value as SiteClass })} data-testid="nbr-site">
        {#each SITES as s (s)}<option value={s}>{s}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nbr.seismic.use')}</span>
      <select value={v.use ?? SEISMIC_DEFAULTS.use} onchange={(e) => set({ use: e.currentTarget.value as UseCategory })} data-testid="nbr-use">
        {#each USES as u (u)}<option value={u}>{u} · I = {IMPORTANCE[u]}</option>{/each}
      </select></label>
  </div>
  {#if !agOk}<p class="pk-warn" data-testid="nbr-seismic-missing">{t('loads.nbr.seismic.blocked.ag')}</p>{/if}
  {#if zone !== null}<p class="pk-hint" data-testid="nbr-seismic-zone">{tp(zone === 0 ? 'loads.nbr.seismic.zoneZero' : zone === 1 ? 'loads.nbr.seismic.zoneOne' : 'loads.nbr.seismic.zone', { zone })}</p>{/if}
  {#if site === 'F'}<p class="pk-warn">{t('loads.nbr.seismic.blocked.siteF')}</p>{/if}
  {#if preview}
    <p class="pk-hint" data-testid="nbr-seismic-preview">{tp('loads.nbr.seismic.preview', {
      ca: preview.ca.toFixed(2), cv: preview.cv.toFixed(2), ags0: preview.ags0.toFixed(4), ags1: preview.ags1.toFixed(4), plateau: (2.5 * preview.ags0).toFixed(4) })}</p>
  {/if}
</div>

{#if zone === null || zone >= 2}
<div class="al-sub">
  <span class="al-sub-title">{t('loads.nbr.seismic.systemTitle')}<InfoTip text={t('loads.nbr.seismic.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nbr.seismic.systemLabel')}</span>
      <select value={v.system ?? SEISMIC_DEFAULTS.system} onchange={(e) => set({ system: e.currentTarget.value })} data-testid="nbr-system">
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R = {s.r} · {t(`loads.nbr.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nbr.seismic.systemY')}</span>
      <select value={v.systemY ?? ''} onchange={(e) => set({ systemY: e.currentTarget.value || undefined })} data-testid="nbr-system-y">
        <option value="">{t('loads.tr.seismic.sameSystem')}</option>
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R = {s.r} · {t(`loads.nbr.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nbr.seismic.structure')}</span>
      <select value={v.structure ?? SEISMIC_DEFAULTS.structure} onchange={(e) => set({ structure: e.currentTarget.value as PeriodStructure })} data-testid="nbr-structure">
        {#each STRUCTURES as s (s)}<option value={s}>Cₜ = {PERIOD[s].ct}, x = {PERIOD[s].x} · {t(`loads.nbr.seismic.structure.${s}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">{t('loads.nbr.seismic.tp')}</span>
      <input type="number" min="0" step="0.01" value={v.tp ?? ''} oninput={(e) => set({ tp: num(e) })} data-testid="nbr-tp" /></label>
  </div>
</div>
{/if}
<div class="al-sub">
  <p class="pk-hint" data-testid="nbr-ecc">{t('loads.nbr.seismic.eccentricity')}</p>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="nbr-seismic-x" />{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="nbr-seismic-y" />{axisName(1)}</label>
  </div>
</div>
