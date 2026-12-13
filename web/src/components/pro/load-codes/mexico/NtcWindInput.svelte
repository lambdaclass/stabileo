<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import Hint from '../../Hint.svelte';
  import { WIND_DEFAULTS, type NtcWindInput, type Roughness, type Topography } from '../../../../lib/codes/mexico/inputs';
  import { TOPOGRAPHY, basePressure, frz } from '../../../../lib/codes/mexico/ntc-wind';

  let { value, onchange }: CodeInputProps<NtcWindInput> = $props();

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
</script>

<div class="al-sub" data-testid="ntc-wind-input">
  <span class="al-sub-title">{t('loads.ntc.wind.title')}</span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">V<sub>R</sub> [m/s]</span>
      <input type="number" min="0" step="0.5" value={v.vr ?? ''} oninput={(e) => set({ vr: num(e) })} data-testid="ntc-wind-vr" /></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.ntc.wind.roughness')}</span>
      <select value={roughness} onchange={(e) => set({ roughness: e.currentTarget.value as Roughness })} data-testid="ntc-wind-roughness">
        {#each ROUGH as r (r)}<option value={r}>{r} · {t(`loads.ntc.wind.roughness${r}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.ntc.wind.topography')}</span>
      <select value={topography} onchange={(e) => set({ topography: e.currentTarget.value as Topography })} data-testid="ntc-wind-topography">
        {#each TOPO as x (x)}<option value={x}>Fₜ = {TOPOGRAPHY[x]} · {t(`loads.ntc.wind.topography${x}`)}</option>{/each}
      </select></label>
  </div>
  {#if !(v.vr && v.vr > 0)}<p class="pk-warn" data-testid="ntc-wind-missing">{t('loads.ntc.wind.blocked.vr')}</p>{:else}
    <table class="ntc-bands" data-testid="ntc-wind-bands">
      <thead><tr><th>z [m]</th><th>F<sub>rz</sub></th><th>q<sub>z</sub> [kN/m²]</th></tr></thead>
      <tbody>{#each heights as z (z)}<tr><td>{z}</td><td>{frz(roughness, z).toFixed(3)}</td><td>{basePressure(v.vr, roughness, topography, z).toFixed(3)}</td></tr>{/each}</tbody>
    </table>
  {/if}
  <p class="pk-hint">{tp('loads.ntc.wind.cp', { windward: 0.8, leeward: 0.4 })}</p>
  <Hint text={t('loads.ntc.wind.hint')} />
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="ntc-wind-x" />±X</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="ntc-wind-y" />±Y</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .ntc-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .ntc-bands th, .ntc-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .ntc-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
