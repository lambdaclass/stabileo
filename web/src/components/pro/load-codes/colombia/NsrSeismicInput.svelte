<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { SEISMIC_DEFAULTS, groupOf, type NsrSeismicInput, type PeriodStructure, type Soil } from '../../../../lib/codes/colombia/inputs';
  import { PERIOD, SYSTEMS, nsrSpectrum } from '../../../../lib/codes/colombia/nsr-spectrum';
  import { DEPARTMENTS, municipalitiesOf, municipality } from '../../../../lib/codes/colombia/nsr-municipios';

  let { value, onchange, codeInputs }: CodeInputProps<NsrSeismicInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<NsrSeismicInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const soil = $derived(v.soil ?? SEISMIC_DEFAULTS.soil);
  const SOILS: Soil[] = ['A', 'B', 'C', 'D', 'E', 'F'];
  const STRUCTURES = Object.keys(PERIOD) as PeriodStructure[];
  const place = $derived(municipality(v.municipality));
  let chosen = $state<string>('');
  const department = $derived(place?.department ?? chosen);
  const towns = $derived(department ? municipalitiesOf(department) : []);
  const aa = $derived(v.aa ?? place?.aa);
  const av = $derived(v.av ?? place?.av);
  const group = $derived(groupOf({ codeInputs }));
  const inRange = (x: number | undefined) => x !== undefined && x >= 0.05 && x <= 0.5;
  const preview = $derived(inRange(aa) && inRange(av) && soil !== 'F' ? nsrSpectrum(aa!, av!, soil, group) : null);
</script>

<div class="al-sub" data-testid="nsr-seismic-input">
  <span class="al-sub-title">{t('loads.nsr.seismic.siteTitle')}</span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nsr.seismic.department')}</span>
      <select value={department} onchange={(e) => { chosen = e.currentTarget.value; set({ municipality: undefined, aa: undefined, av: undefined }); }} data-testid="nsr-department">
        <option value="">—</option>
        {#each DEPARTMENTS as d (d)}<option value={d}>{d}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nsr.seismic.municipality')}</span>
      <select value={v.municipality ?? ''} disabled={!department} onchange={(e) => set({ municipality: e.currentTarget.value || undefined, aa: undefined, av: undefined })} data-testid="nsr-municipality">
        <option value="">—</option>
        {#each towns as m (m.code)}<option value={m.code}>{m.name} · Aa {m.aa} · Av {m.av}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">A<sub>a</sub></span>
      <input type="number" min="0.05" max="0.5" step="0.05" value={v.aa ?? ''} placeholder={place ? String(place.aa) : ''} oninput={(e) => set({ aa: num(e) })} data-testid="nsr-aa" /></label>
    <label class="al-field"><span class="al-label">A<sub>v</sub></span>
      <input type="number" min="0.05" max="0.5" step="0.05" value={v.av ?? ''} placeholder={place ? String(place.av) : ''} oninput={(e) => set({ av: num(e) })} data-testid="nsr-av" /></label>
    <label class="al-field"><span class="al-label">{t('loads.nsr.seismic.soil')}</span>
      <select value={soil} onchange={(e) => set({ soil: e.currentTarget.value as Soil })} data-testid="nsr-soil">
        {#each SOILS as s (s)}<option value={s}>{s}</option>{/each}
      </select></label>
  </div>
  {#if aa === undefined || av === undefined}<p class="pk-warn" data-testid="nsr-seismic-missing">{t('loads.nsr.seismic.blocked.hazard')}</p>{/if}
  {#if soil === 'F'}<p class="pk-warn">{t('loads.nsr.seismic.blocked.soilF')}</p>{/if}
  {#if preview}
    <p class="pk-hint" data-testid="nsr-seismic-preview">{tp('loads.nsr.seismic.preview', {
      zone: t(`loads.nsr.seismic.zone.${preview.zone}`), fa: preview.fa.toFixed(2), fv: preview.fv.toFixed(2), i: preview.i, tc: preview.tc.toFixed(3), plateau: (2.5 * preview.aa * preview.fa * preview.i).toFixed(3) })}</p>
  {/if}
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.nsr.seismic.systemTitle')}<InfoTip text={t('loads.nsr.seismic.periodHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nsr.seismic.systemLabel')}</span>
      <select value={v.system ?? SEISMIC_DEFAULTS.system} onchange={(e) => set({ system: e.currentTarget.value })} data-testid="nsr-system">
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R₀ = {s.r0} · {t(`loads.nsr.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nsr.seismic.systemY')}</span>
      <select value={v.systemY ?? ''} onchange={(e) => set({ systemY: e.currentTarget.value || undefined })} data-testid="nsr-system-y">
        <option value="">{t('loads.tr.seismic.sameSystem')}</option>
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R₀ = {s.r0} · {t(`loads.nsr.seismic.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nsr.seismic.structure')}</span>
      <select value={v.structure ?? SEISMIC_DEFAULTS.structure} onchange={(e) => set({ structure: e.currentTarget.value as PeriodStructure })} data-testid="nsr-structure">
        {#each STRUCTURES as s (s)}<option value={s}>Ct = {PERIOD[s].ct}, α = {PERIOD[s].alpha} · {t(`loads.nsr.seismic.structure.${s}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">{t('loads.nsr.seismic.tp')}</span>
      <input type="number" min="0" step="0.01" value={v.tp ?? ''} oninput={(e) => set({ tp: num(e) })} data-testid="nsr-tp" /></label>
    <label class="al-field"><span class="al-label">φ<sub>a</sub></span>
      <input type="number" min="0" max="1" step="0.05" value={v.phiA ?? ''} placeholder="1" oninput={(e) => set({ phiA: num(e) })} data-testid="nsr-phia" /></label>
    <label class="al-field"><span class="al-label">φ<sub>p</sub></span>
      <input type="number" min="0" max="1" step="0.05" value={v.phiP ?? ''} placeholder="1" oninput={(e) => set({ phiP: num(e) })} data-testid="nsr-phip" /></label>
    <label class="al-field"><span class="al-label">φ<sub>r</sub></span>
      <input type="number" min="0" max="1" step="0.05" value={v.phiR ?? ''} placeholder="1" oninput={(e) => set({ phiR: num(e) })} data-testid="nsr-phir" /></label>
  </div>
  <p class="pk-hint" data-testid="nsr-ecc">{t('loads.nsr.seismic.eccentricity')}</p>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="nsr-seismic-x" />{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="nsr-seismic-y" />{axisName(1)}</label>
  </div>
</div>
