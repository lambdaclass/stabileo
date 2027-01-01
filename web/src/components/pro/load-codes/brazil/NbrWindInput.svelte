<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { fmtAt, fmtBare, unitQ } from '../../../../lib/store/display-units.svelte';
  import QuantityInput from '../../loads/QuantityInput.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { WIND_DEFAULTS, WIND_ECCENTRICITY, WIND_STRUCTURES, type NbrWindInput, type StatisticalGroup, type Terrain, type WindStructure, type WindTorsion } from '../../../../lib/codes/brazil/inputs';
  import { S3, dynamicPressure, s2 } from '../../../../lib/codes/brazil/nbr-wind';

  let { value, onchange }: CodeInputProps<NbrWindInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<NbrWindInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const category = $derived(v.category ?? WIND_DEFAULTS.category);
  const group = $derived(v.group ?? WIND_DEFAULTS.group);
  const vs = $derived((v.v0 ?? WIND_DEFAULTS.v0) * (v.s1 ?? WIND_DEFAULTS.s1) * S3[group]);
  const CATEGORIES: Terrain[] = ['I', 'II', 'III', 'IV', 'V'];
  const GROUPS: StatisticalGroup[] = [1, 2, 3, 4, 5];
  const TORSIONS = Object.keys(WIND_ECCENTRICITY) as WindTorsion[];
  const heights = [5, 10, 20, 40, 80, 150] as const;
</script>

<div class="al-sub" data-testid="nbr-wind-input">
  <span class="al-sub-title">{t('loads.nbr.wind.title')}<InfoTip text={t('loads.nbr.wind.hint')} /></span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">V<sub>0</sub></span>
      <QuantityInput nullable bind:value={() => v.v0 ?? null, (n) => set({ v0: n ?? undefined })} quantity="speed" min={0} placeholder={fmtBare(WIND_DEFAULTS.v0, 'speed', 2)} testid="nbr-wind-v0" wrap="al-unit-field" /></label>
    <label class="al-field"><span class="al-label">S<sub>1</sub></span>
      <input type="number" min="0" step="0.05" value={v.s1 ?? ''} placeholder={String(WIND_DEFAULTS.s1)} oninput={(e) => set({ s1: num(e) })} data-testid="nbr-wind-s1" /></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nbr.wind.category')}</span>
      <select value={category} onchange={(e) => set({ category: e.currentTarget.value as Terrain })} data-testid="nbr-wind-category">
        {#each CATEGORIES as c (c)}<option value={c}>{c} · {t(`loads.nbr.wind.category${c}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nbr.wind.group')}</span>
      <select value={String(group)} onchange={(e) => set({ group: Number(e.currentTarget.value) as StatisticalGroup })} data-testid="nbr-wind-group">
        {#each GROUPS as g (g)}<option value={String(g)}>S₃ = {S3[g]} · {t(`loads.nbr.wind.group${g}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nbr.wind.structureLabel')}<InfoTip text={t('loads.nbr.wind.structureHint')} /></span>
      <select value={v.structure ?? WIND_DEFAULTS.structure} onchange={(e) => set({ structure: e.currentTarget.value as WindStructure })} data-testid="nbr-wind-structure">
        {#each WIND_STRUCTURES as s (s)}<option value={s}>{t(`loads.nbr.wind.structure.${s}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nbr.wind.torsion')}</span>
      <select value={v.torsion ?? WIND_DEFAULTS.torsion} onchange={(e) => set({ torsion: e.currentTarget.value as WindTorsion })} data-testid="nbr-wind-torsion">
        {#each TORSIONS as k (k)}<option value={k}>{t(`loads.nbr.wind.torsion.${k}`)}</option>{/each}
      </select></label>
  </div>
  <table class="nbr-bands" data-testid="nbr-wind-bands">
    <thead><tr><th>z [{unitQ('length')}]</th><th>S₂ (A)</th><th>q [{unitQ('areaLoad')}]</th></tr></thead>
    <tbody>{#each heights as z (z)}<tr><td>{fmtBare(z, 'length', 2)}</td><td>{s2(category, 'A', z).toFixed(3)}</td><td>{fmtAt(dynamicPressure(vs * s2(category, 'A', z)), 'areaLoad', 3)}</td></tr>{/each}</tbody>
  </table>
  <p class="pk-hint" data-testid="nbr-wind-summary">{tp('loads.nbr.wind.summary', { vs: vs.toFixed(1) })}</p>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="nbr-wind-x" />±{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="nbr-wind-y" />±{axisName(1)}</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .nbr-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .nbr-bands th, .nbr-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .nbr-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
