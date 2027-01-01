<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import UnitInput from '../../../UnitInput.svelte';
  import { fmtAt, fmtBare, headed, unitQ } from '../../../../lib/store/display-units.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { BASIC_SPEEDS, CYCLONIC, STRUCTURE_CLASSES, TERRAINS, WIND_DEFAULTS, type BasicSpeed, type Cyclonic, type IsWindInput, type StructureClass, type Terrain } from '../../../../lib/codes/india/inputs';
  import { CITIES, K4, cityOf, k1, k2 } from '../../../../lib/codes/india/is-wind';

  let { value, onchange }: CodeInputProps<IsWindInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<IsWindInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const terrain = $derived(v.terrain ?? WIND_DEFAULTS.terrain);
  const cls = $derived(v.structureClass ?? WIND_DEFAULTS.structureClass);
  const vb = $derived(v.city !== undefined ? cityOf(v.city) : BASIC_SPEEDS.includes(v.zone as BasicSpeed) ? v.zone : undefined);
  const heights = [10, 15, 20, 30, 50, 100] as const;
</script>

<div class="al-sub" data-testid="is-wind-input">
  <span class="al-sub-title">{t('loads.is.wind.title')}<InfoTip text={t('loads.is.wind.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.is.wind.city')}</span>
      <select value={v.city ?? ''} onchange={(e) => set({ city: e.currentTarget.value || undefined })} data-testid="is-wind-city">
        <option value="">—</option>
        {#each CITIES as c (c)}<option value={c}>{c} · {fmtBare(cityOf(c) ?? 0, 'speed', 2)} {unitQ('speed')}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">V<sub>b</sub> [{unitQ('speed')}]</span>
      <select value={vb === undefined ? '' : String(vb)} disabled={v.city !== undefined} onchange={(e) => set({ zone: e.currentTarget.value ? (Number(e.currentTarget.value) as BasicSpeed) : undefined })} data-testid="is-wind-zone">
        <option value="">—</option>
        {#each BASIC_SPEEDS as s (s)}<option value={String(s)}>{fmtBare(s, 'speed', 2)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.is.wind.terrain')}</span>
      <select value={String(terrain)} onchange={(e) => set({ terrain: Number(e.currentTarget.value) as Terrain })} data-testid="is-wind-terrain">
        {#each TERRAINS as x (x)}<option value={String(x)}>{x} · {t(`loads.is.wind.terrain${x}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.is.wind.classLabel')}</span>
      <select value={cls} onchange={(e) => set({ structureClass: e.currentTarget.value as StructureClass })} data-testid="is-wind-class">
        {#each STRUCTURE_CLASSES as c (c)}<option value={c}>{vb !== undefined ? `k1 = ${k1(c, vb)} · ` : ''}{t(`loads.is.wind.class.${c}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.is.wind.cyclonic')}</span>
      <select value={v.cyclonic ?? WIND_DEFAULTS.cyclonic} onchange={(e) => set({ cyclonic: e.currentTarget.value as Cyclonic })} data-testid="is-wind-cyclonic">
        {#each CYCLONIC as c (c)}<option value={c}>k4 = {K4[c]} · {t(`loads.is.wind.cyclonic.${c}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">k<sub>3</sub></span>
      <input type="number" min="1" max="1.36" step="0.01" value={v.k3 ?? ''} placeholder={String(WIND_DEFAULTS.k3)} oninput={(e) => set({ k3: num(e) })} data-testid="is-wind-k3" /></label>
    <label class="al-field"><span class="al-label">{headed(t('loads.is.wind.area'), unitQ('planArea'))}</span>
      <UnitInput value={v.tributaryAreaM2 ?? NaN} qty="planArea" unit={false} min={0} live onchange={(tributaryAreaM2) => set({ tributaryAreaM2 })} onempty={() => set({ tributaryAreaM2: undefined })} testid="is-wind-area" /></label>
  </div>
  {#if v.city !== undefined && vb === undefined}<p class="pk-warn" data-testid="is-wind-city-unknown">{tp('loads.is.wind.blocked.city', { city: v.city })}</p>
  {:else if vb === undefined}<p class="pk-warn" data-testid="is-wind-missing">{t('loads.is.wind.blocked.speed')}</p>{/if}
  <table class="is-bands" data-testid="is-wind-bands">
    <thead><tr><th>z [{unitQ('length')}]</th><th>k<sub>2</sub></th>{#if vb !== undefined}<th>V<sub>z</sub> [{unitQ('speed')}]</th>{/if}</tr></thead>
    <tbody>{#each heights as z (z)}<tr><td>{fmtBare(z, 'length', 2)}</td><td>{k2(terrain, z).toFixed(2)}</td>{#if vb !== undefined}<td>{fmtAt(vb * k1(cls, vb) * k2(terrain, z) * (v.k3 ?? 1) * K4[v.cyclonic ?? 'none'], 'speed', 1)}</td>{/if}</tr>{/each}</tbody>
  </table>
  <p class="pk-hint">{tp('loads.is.wind.dynamicHint', { ratio: 5 })}</p>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="is-wind-x" />±{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="is-wind-y" />±{axisName(1)}</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .is-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .is-bands th, .is-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .is-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
