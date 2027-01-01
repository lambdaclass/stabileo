<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { fmtAt, fmtBare, unitQ } from '../../../../lib/store/display-units.svelte';
  import QuantityInput from '../../loads/QuantityInput.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { BD_ADAPTER, ENCLOSURES, EXPOSURES, WIND_DEFAULTS, categoryOf, type BdBasisInput, type BdEnclosure, type BdExposure, type BdWindInput } from '../../../../lib/codes/bangladesh/inputs';
  import { IMPORTANCE, basicSpeed, velocityPressure, windInputRefusal } from '../../../../lib/codes/bangladesh/bnbc-wind';
  import { windPlaces } from '../../../../lib/codes/bangladesh/places';

  let { value, onchange, codeInputs }: CodeInputProps<BdWindInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<BdWindInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const refusal = $derived(windInputRefusal(v, (codeInputs?.[BD_ADAPTER.basis] ?? {}) as BdBasisInput));
  const speed = $derived(refusal ? undefined : basicSpeed(v));
  const exposure = $derived(v.exposure ?? WIND_DEFAULTS.exposure);
  const importance = $derived(IMPORTANCE[categoryOf({ codeInputs })]);
  const heights = [5, 10, 20, 30, 50] as const;
</script>

<div class="al-sub" data-testid="bd-wind-input">
  <span class="al-sub-title">{t('loads.bd.wind.title')}<InfoTip text={t('loads.bd.wind.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bd.wind.location')}</span>
      <select value={v.location ?? ''} onchange={(e) => set({ location: e.currentTarget.value || undefined, V: undefined })} data-testid="bd-wind-location">
        <option value="">{t('loads.bd.wind.typed')}</option>
        {#each windPlaces() as p (p.name)}<option value={p.name}>{p.name} · {fmtBare(p.v ?? 0, 'speed', 2)} {unitQ('speed')}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">V</span>
      <QuantityInput nullable bind:value={() => v.location ? (basicSpeed(v)?.v ?? null) : (v.V ?? null), (n) => set({ V: n ?? undefined })} quantity="speed" min={0} disabled={v.location !== undefined} testid="bd-wind-speed" wrap="al-unit-field" /></label>
    <label class="al-field"><span class="al-label">{t('loads.bd.wind.exposure')}</span>
      <select value={exposure} onchange={(e) => set({ exposure: e.currentTarget.value as BdExposure })} data-testid="bd-wind-exposure">
        {#each EXPOSURES as x (x)}<option value={x}>{x} · {t(`loads.bd.wind.exposure.${x}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">K<sub>zt</sub></span>
      <input type="number" min="1" step="0.01" value={v.kzt ?? ''} placeholder="1" oninput={(e) => set({ kzt: num(e) })} data-testid="bd-wind-kzt" /></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bd.wind.enclosure')}</span>
      <select value={v.enclosure ?? WIND_DEFAULTS.enclosure} onchange={(e) => set({ enclosure: e.currentTarget.value as BdEnclosure })} data-testid="bd-wind-enclosure">
        {#each ENCLOSURES as x (x)}<option value={x}>{t(`loads.bd.wind.enclosure.${x}`)}</option>{/each}
      </select></label>
  </div>
  {#if refusal || !speed}<p class="pk-warn" data-testid="bd-wind-missing">{refusal ? tp(refusal.key, refusal.params as Record<string, string | number>) : t('loads.bd.wind.blocked.speed')}</p>
  {:else}
    <table class="bd-bands" data-testid="bd-wind-bands">
      <thead><tr><th>z [{unitQ('length')}]</th><th>q<sub>z</sub> [{unitQ('areaLoad')}]</th></tr></thead>
      <tbody>{#each heights as z (z)}<tr><td>{fmtBare(z, 'length', 2)}</td><td>{fmtAt(velocityPressure(z, { V: speed.v, exposure, kzt: v.kzt ?? WIND_DEFAULTS.kzt, importance }) / 1000, 'areaLoad', 3)}</td></tr>{/each}</tbody>
    </table>
    <p class="pk-hint">{tp('loads.bd.wind.preview', { v: speed.v, i: importance })}</p>
  {/if}
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="bd-wind-x" />±{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="bd-wind-y" />±{axisName(1)}</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .bd-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .bd-bands th, .bd-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .bd-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
