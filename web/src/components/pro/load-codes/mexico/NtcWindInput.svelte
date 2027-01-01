<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import UnitInput from '../../../UnitInput.svelte';
  import { fmtAt, fmtBare, unitQ } from '../../../../lib/store/display-units.svelte';
  import QuantityInput from '../../loads/QuantityInput.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { WIND_DEFAULTS, groupOf, WIND_PLACES, type NtcWindInput, type Roughness, type Topography, type WindPlace } from '../../../../lib/codes/mexico/inputs';
  import { TOPOGRAPHY, basePressure, frz } from '../../../../lib/codes/mexico/ntc-wind';
  import { COUNTRY_AIR, COUNTRY_FT, countryWind } from '../../../../lib/codes/mexico/country-wind';
  import { ALCALDIAS, RETURN_PERIOD, coloniaSpeeds, coloniasOf } from '../../../../lib/codes/mexico/ntc-colonias';

  let { value, onchange, codeInputs = {} }: CodeInputProps<NtcWindInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<NtcWindInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const roughness = $derived(v.roughness ?? WIND_DEFAULTS.roughness);
  const topography = $derived(v.topography ?? WIND_DEFAULTS.topography);
  const ROUGH: Roughness[] = ['R1', 'R2', 'R3', 'R4'];
  const TOPO = Object.keys(TOPOGRAPHY) as Topography[];
  const heights = [5, 10, 20, 40, 80, 150] as const;
  let picked = $state('');
  const alcaldia = $derived(v.colonia?.alcaldia ?? picked);
  const period = $derived(RETURN_PERIOD[groupOf({ codeInputs })]);
  const speeds = $derived(coloniaSpeeds(v.colonia));
  const vr = $derived(v.colonia ? speeds?.[period] : v.vr);
  const country = $derived(v.place === 'country');
  const site = $derived(country ? countryWind(v) : null);
  const kmh = $derived(v.vr === undefined ? '' : Math.round(v.vr * 3600) / 1000);
  const setKmh = (e: Event) => { const x = num(e); set({ vr: x === undefined ? undefined : x / 3.6 }); };
  const setPlace = (place: WindPlace) => set({ place, colonia: undefined, topography: undefined, ft: undefined });
  const setSite = (x: string) => set(x === 'exposed' ? { topography: undefined, ft: 1.2 } : { topography: x as Topography, ft: undefined });
  const q = $derived(site ? ('blocked' in site ? null : site.q) : vr && vr > 0 ? (z: number) => basePressure(vr, roughness, topography, z) : null);
  const pickAlcaldia = (a: string) => { picked = a; set({ colonia: undefined }); };
</script>

<div class="al-sub" data-testid="ntc-wind-input">
  <span class="al-sub-title">{t(country ? 'loads.ntc.wind.country.title' : 'loads.ntc.wind.title')}<InfoTip text={t(country ? 'loads.ntc.wind.country.hint' : 'loads.ntc.wind.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.ntc.wind.place')}</span>
      <select value={v.place ?? 'cdmx'} onchange={(e) => setPlace(e.currentTarget.value as WindPlace)} data-testid="ntc-wind-place">
        {#each WIND_PLACES as p (p)}<option value={p}>{t(`loads.ntc.wind.place.${p}`)}</option>{/each}
      </select></label>
    {#if country}
    <label class="al-field"><span class="al-label">V<sub>R</sub> [km/h]</span>
      <input type="number" min="0" step="1" value={kmh} oninput={setKmh} data-testid="mx-wind-vr" /></label>
    <label class="al-field"><span class="al-label">{t('loads.ntc.wind.country.altitude')}</span>
      <UnitInput value={v.altitudeM ?? NaN} qty="length" min={0} placeholder={fmtBare(COUNTRY_AIR.altitudeM, 'length', 2)} live onchange={(altitudeM) => set({ altitudeM })} onempty={() => set({ altitudeM: undefined })} testid="mx-wind-altitude" /></label>
    <label class="al-field"><span class="al-label">τ [°C]<InfoTip text={t('loads.ntc.wind.country.minTemp')} /></span>
      <input type="number" step="1" value={v.minTempC ?? ''} placeholder={String(COUNTRY_AIR.minTempC)} oninput={(e) => set({ minTempC: num(e) })} data-testid="mx-wind-temp" /></label>
    {:else}
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.ntc.wind.alcaldia')}</span>
      <select value={alcaldia} onchange={(e) => pickAlcaldia(e.currentTarget.value)} data-testid="ntc-wind-alcaldia">
        <option value="">{t('loads.ntc.wind.typed')}</option>
        {#each ALCALDIAS as a (a)}<option value={a}>{a}</option>{/each}
      </select></label>
    {#if alcaldia}
      <label class="al-field al-field-wide"><span class="al-label">{t('loads.ntc.wind.colonia')}</span>
        <select value={v.colonia?.name ?? ''} onchange={(e) => set({ colonia: e.currentTarget.value ? { alcaldia, name: e.currentTarget.value } : undefined })} data-testid="ntc-wind-colonia">
          <option value="" disabled>{t('loads.ntc.wind.coloniaPick')}</option>
          {#each coloniasOf(alcaldia) as c (c)}<option value={c}>{c}</option>{/each}
        </select></label>
    {/if}
    <label class="al-field"><span class="al-label">V<sub>R</sub></span>
      <QuantityInput nullable bind:value={() => v.colonia ? (vr ?? null) : (v.vr ?? null), (n) => set({ vr: n ?? undefined })} quantity="speed" min={0} disabled={!!v.colonia} testid="ntc-wind-vr" wrap="al-unit-field" /></label>
    {/if}
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.ntc.wind.roughness')}</span>
      <select value={roughness} onchange={(e) => set({ roughness: e.currentTarget.value as Roughness })} data-testid="ntc-wind-roughness">
        {#each ROUGH as r (r)}<option value={r}>{r} · {t(`loads.ntc.wind.roughness${r}`)}</option>{/each}
      </select></label>
    {#if country}
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.ntc.wind.topography')}</span>
      <select value={v.ft !== undefined ? 'exposed' : topography} onchange={(e) => setSite(e.currentTarget.value)} data-testid="mx-wind-topography">
        {#each ['T2', 'T3'] as const as x (x)}<option value={x}>Fₜ = {COUNTRY_FT[x]} · {t(`loads.ntc.wind.topography${x}`)}</option>{/each}
        <option value="exposed">{t('loads.ntc.wind.country.exposed')}</option>
      </select></label>
    {#if v.ft !== undefined}<label class="al-field"><span class="al-label">F<sub>T</sub></span>
      <input type="number" min="1" step="0.05" value={v.ft} oninput={(e) => set({ ft: num(e) ?? 1 })} data-testid="mx-wind-ft" /></label>{/if}
    {:else}
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.ntc.wind.topography')}</span>
      <select value={topography} onchange={(e) => set({ topography: e.currentTarget.value as Topography })} data-testid="ntc-wind-topography">
        {#each TOPO as x (x)}<option value={x}>Fₜ = {TOPOGRAPHY[x]} · {t(`loads.ntc.wind.topography${x}`)}</option>{/each}
      </select></label>
    {/if}
  </div>
  {#if speeds}<p class="pk-hint" data-testid="ntc-wind-colonia-vr">{tp('loads.ntc.wind.coloniaVr', { v10: speeds[10], v50: speeds[50], v200: speeds[200], period })}</p>{/if}
  {#if !q}<p class="pk-warn" data-testid="ntc-wind-missing">{t(country ? 'loads.ntc.wind.country.blocked.vr' : 'loads.ntc.wind.blocked.vr')}</p>{:else}
    <table class="ntc-bands" data-testid="ntc-wind-bands">
      <thead><tr><th>z [{unitQ('length')}]</th><th>F<sub>rz</sub></th><th>q<sub>z</sub> [{unitQ('areaLoad')}]</th></tr></thead>
      <tbody>{#each heights as z (z)}<tr><td>{fmtBare(z, 'length', 2)}</td><td>{frz(roughness, z).toFixed(3)}</td><td>{fmtAt(q(z), 'areaLoad', 3)}</td></tr>{/each}</tbody>
    </table>
  {/if}
  <p class="pk-hint">{country ? t('loads.ntc.wind.country.cp') : tp('loads.ntc.wind.cp', { windward: 0.8, leeward: 0.4 })}</p>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="ntc-wind-x" />±{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="ntc-wind-y" />±{axisName(1)}</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .ntc-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .ntc-bands th, .ntc-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .ntc-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
