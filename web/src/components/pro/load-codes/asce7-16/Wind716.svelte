<script lang="ts" generics="I extends WindFields716">
  import { axisName } from '../../../../lib/axes/display';
  import UnitInput from '../../../UnitInput.svelte';
  import { fmtAt, fmtBare, unitQ } from '../../../../lib/store/display-units.svelte';
  import type { Snippet } from 'svelte';
  import { t, tp } from '../../../../lib/i18n';
  import InfoTip from '../../../InfoTip.svelte';
  import { WIND_DEFAULTS_716, groundElevationKe, velocityPressure, type WindFields716 } from '../../../../lib/codes/asce7-16/wind';
  import type { EngineMessage } from '../../../../lib/codes/message';
  import type { Enclosure, Exposure } from '../../../../lib/codes/cirsoc102/wind';

  interface Props {
    value: I;
    onchange: (next: I) => void;
    /** The prefix of the code's messages, such as `loads.pk`, and of the panel's test ids. */
    prefix: string;
    id: string;
    /** V, m/s, where the inputs give one. */
    speed: number | undefined;
    refusal: EngineMessage | undefined;
    speedFields: Snippet;
  }
  let { value: v, onchange, prefix, id, speed, refusal, speedFields }: Props = $props();

  const EXPOSURES: readonly Exposure[] = ['B', 'C', 'D'];
  const ENCLOSURES: readonly Enclosure[] = ['enclosed', 'partiallyEnclosed'];
  const HEIGHTS = [5, 10, 20, 30, 50] as const;
  const set = (patch: Partial<WindFields716>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const exposure = $derived(v.exposure ?? WIND_DEFAULTS_716.exposure);
  const ke = $derived(v.groundElevationM !== undefined ? groundElevationKe(v.groundElevationM) : 1);
</script>

<div class="al-sub" data-testid="{id}-wind-input">
  <span class="al-sub-title">{t(`${prefix}.wind.title`)}<InfoTip text={t(`${prefix}.wind.hint`)} /></span>
  <div class="al-grid">
    {@render speedFields()}
    <label class="al-field"><span class="al-label">{t('autoLoad.windExposure')}</span>
      <select value={exposure} onchange={(e) => set({ exposure: e.currentTarget.value as Exposure })} data-testid="{id}-wind-exposure">
        {#each EXPOSURES as x (x)}<option value={x}>{x} · {t(`${prefix}.wind.exposure.${x}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">K<sub>zt</sub></span>
      <input type="number" min="1" step="0.01" value={v.kzt ?? ''} placeholder="1" oninput={(e) => set({ kzt: num(e) })} data-testid="{id}-wind-kzt" /></label>
    <label class="al-field"><span class="al-label">{t('loads.asce7.ui.groundElevation')}</span>
      <UnitInput value={v.groundElevationM ?? NaN} qty="length" min={0} placeholder="0" live onchange={(groundElevationM) => set({ groundElevationM })} onempty={() => set({ groundElevationM: undefined })} testid="{id}-wind-elevation" /></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('autoLoad.windEnclosure')}</span>
      <select value={v.enclosure ?? WIND_DEFAULTS_716.enclosure} onchange={(e) => set({ enclosure: e.currentTarget.value as Enclosure })} data-testid="{id}-wind-enclosure">
        {#each ENCLOSURES as x (x)}<option value={x}>{t(`loads.cirsoc102.enclosure.${x}`)}</option>{/each}
      </select></label>
  </div>
  {#if refusal || speed === undefined}<p class="pk-warn" data-testid="{id}-wind-missing">{refusal ? tp(refusal.key, refusal.params as Record<string, string | number>) : t(`${prefix}.wind.blocked.speed`)}</p>
  {:else}
    <table class="pk-bands" data-testid="{id}-wind-bands">
      <thead><tr><th>z [{unitQ('length')}]</th><th>q<sub>z</sub> [{unitQ('areaLoad')}]</th></tr></thead>
      <tbody>{#each HEIGHTS as z (z)}<tr><td>{fmtBare(z, 'length', 2)}</td><td>{fmtAt(velocityPressure(z, { V: speed, exposure, kzt: v.kzt ?? WIND_DEFAULTS_716.kzt, ke }) / 1000, 'areaLoad', 3)}</td></tr>{/each}</tbody>
    </table>
    <p class="pk-hint">{tp(`${prefix}.wind.preview`, { v: speed.toFixed(1), ke: ke.toFixed(3) })}</p>
  {/if}
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="{id}-wind-x" />±{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="{id}-wind-y" />±{axisName(1)}</label>
  </div>
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>

<style>
  .pk-bands { width: auto; border-collapse: collapse; font-size: 0.66rem; font-variant-numeric: tabular-nums; }
  .pk-bands th, .pk-bands td { padding: 2px 10px 2px 0; text-align: left; color: var(--st-text-2); }
  .pk-bands th { color: var(--st-text-3); font-weight: 500; }
</style>
