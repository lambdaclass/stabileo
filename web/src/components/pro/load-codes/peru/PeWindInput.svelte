<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { fmtAt, fmtBare, unitQ } from '../../../../lib/store/display-units.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { WIND_DEFAULTS, type PeWindInput, type WindType } from '../../../../lib/codes/peru/inputs';
  import { C_LEEWARD, C_WINDWARD, MIN_SPEED_KMH, designSpeed, pressure } from '../../../../lib/codes/peru/e020-wind';

  let { value, onchange }: CodeInputProps<PeWindInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<PeWindInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const speed = $derived(v.speedKmh === undefined || !(v.speedKmh > 0) ? undefined : Math.max(v.speedKmh, MIN_SPEED_KMH));
  const heights = [10, 15, 20, 30, 50] as const;
</script>

<div class="al-sub" data-testid="pe-wind-input">
  <span class="al-sub-title">{t('loads.pe.wind.title')}<InfoTip text={t('loads.pe.wind.hint')} /></span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">V [km/h]</span>
      <input type="number" min={MIN_SPEED_KMH} step="1" value={v.speedKmh ?? ''} oninput={(e) => set({ speedKmh: num(e) })} data-testid="pe-wind-speed" /></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.pe.wind.typeLabel')}</span>
      <select value={String(v.type ?? WIND_DEFAULTS.type)} onchange={(e) => set({ type: Number(e.currentTarget.value) as WindType })} data-testid="pe-wind-type">
        <option value="1">{t('loads.pe.wind.type1')}</option>
        <option value="2">{t('loads.pe.wind.type2')}</option>
      </select></label>
  </div>
  {#if v.speedKmh !== undefined && speed === undefined}<p class="pk-warn" data-testid="pe-wind-positive">{t('loads.pe.wind.blocked.positive')}</p>
  {:else if speed === undefined}<p class="pk-warn" data-testid="pe-wind-missing">{tp('loads.pe.wind.blocked.speed', { min: MIN_SPEED_KMH })}</p>
  {:else}
    <table class="pe-bands" data-testid="pe-wind-bands">
      <thead><tr><th>h [{unitQ('length')}]</th><th>V<sub>h</sub> [km/h]</th><th>P<sub>h</sub> [{unitQ('areaLoad')}]</th></tr></thead>
      <tbody>{#each heights as h (h)}<tr><td>{fmtBare(h, 'length', 2)}</td><td>{designSpeed(speed, h).toFixed(1)}</td><td>{fmtAt(pressure(C_WINDWARD - C_LEEWARD, designSpeed(speed, h)), 'areaLoad', 3)}</td></tr>{/each}</tbody>
    </table>
  {/if}
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="pe-wind-x" />±{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="pe-wind-y" />±{axisName(1)}</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .pe-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .pe-bands th, .pe-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .pe-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
