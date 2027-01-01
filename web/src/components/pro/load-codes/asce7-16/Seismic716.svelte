<script lang="ts" generics="I extends SeismicFields716">
  import type { Snippet } from 'svelte';
  import { t, tp } from '../../../../lib/i18n';
  import InfoTip from '../../../InfoTip.svelte';
  import { axisName } from '../../../../lib/axes/display';
  import { PERIOD_PARAMETERS, SYSTEMS, designCategory } from '../../../../lib/codes/asce7/seismic';
  import type { SeismicFields716 } from '../../../../lib/codes/asce7-16/seismic';
  import { SITE_CLASSES_716, type SiteClass716, type Spectrum716 } from '../../../../lib/codes/asce7-16/spectrum';

  interface Props {
    value: I;
    onchange: (next: I) => void;
    /** The prefix of the code's messages, such as `loads.pk`, and of the panel's test ids. */
    prefix: string;
    id: string;
    siteName: (c: SiteClass716) => string;
    defaults: { siteClass: SiteClass716; systemKey: string; periodKey: string; tl: number };
    risk: 'I' | 'II' | 'III' | 'IV';
    spectrum: (v: I & { ss: number; s1: number }) => Spectrum716 | 'siteResponse';
    extra?: Snippet;
  }
  let { value: v, onchange, prefix, id, siteName, defaults, risk, spectrum, extra }: Props = $props();

  const set = (patch: Partial<SeismicFields716>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const site = $derived(v.siteClass ?? defaults.siteClass);
  const sp = $derived(SITE_CLASSES_716.includes(site) && v.ss !== undefined && v.s1 !== undefined && v.ss >= 0 && v.s1 >= 0 ? spectrum({ ...v, ss: v.ss, s1: v.s1 }) : undefined);
</script>

<div class="al-sub" data-testid="{id}-seismic-input">
  <span class="al-sub-title">{t(`${prefix}.seismic.siteTitle`)}<InfoTip text={t(`${prefix}.seismic.siteHint`)} /></span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">S<sub>S</sub> [g]</span>
      <input type="number" min="0" step="0.01" value={v.ss ?? ''} oninput={(e) => set({ ss: num(e) })} data-testid="{id}-seismic-ss" /></label>
    <label class="al-field"><span class="al-label">S<sub>1</sub> [g]</span>
      <input type="number" min="0" step="0.01" value={v.s1 ?? ''} oninput={(e) => set({ s1: num(e) })} data-testid="{id}-seismic-s1" /></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.asce7.ui.siteClass')}</span>
      <select value={site} onchange={(e) => set({ siteClass: e.currentTarget.value as SiteClass716 })} data-testid="{id}-seismic-site">
        {#each SITE_CLASSES_716 as s (s)}<option value={s}>{siteName(s)} · {t(`${prefix}.seismic.site.${s}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">T<sub>L</sub> [s]</span>
      <input type="number" min="1" step="1" value={v.tl ?? ''} placeholder={String(defaults.tl)} oninput={(e) => set({ tl: num(e) })} data-testid="{id}-seismic-tl" /></label>
  </div>
  {@render extra?.()}
  {#if !sp}<p class="pk-warn" data-testid="{id}-seismic-missing">{t(`${prefix}.seismic.blocked.noSpectrum`)}</p>
  {:else if sp === 'siteResponse'}<p class="pk-warn">{tp(`${prefix}.seismic.blocked.siteResponse`, { site })}</p>
  {:else}<p class="pk-hint" data-testid="{id}-seismic-preview">{tp(`${prefix}.seismic.preview`, { fa: sp.fa.toFixed(2), fv: sp.fv.toFixed(2), sds: sp.sds.toFixed(3), sd1: sp.sd1.toFixed(3), sdc: designCategory(sp.sds, sp.sd1, v.s1 ?? 0, risk) })}</p>{/if}
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.asce7.ui.system')}<InfoTip text={t(`${prefix}.seismic.systemHint`)} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.asce7.ui.systemRow')}</span>
      <select value={v.systemKey ?? defaults.systemKey} onchange={(e) => set({ systemKey: e.currentTarget.value })} data-testid="{id}-seismic-system">
        {#each Object.keys(SYSTEMS) as k (k)}<option value={k}>R = {SYSTEMS[k]!.r} · {t(`loads.asce7.system.${k}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t(`${prefix}.seismic.systemY`)}</span>
      <select value={v.systemKeyY ?? ''} onchange={(e) => set({ systemKeyY: e.currentTarget.value || undefined })} data-testid="{id}-seismic-system-y">
        <option value="">{t('loads.tr.seismic.sameSystem')}</option>
        {#each Object.keys(SYSTEMS) as k (k)}<option value={k}>R = {SYSTEMS[k]!.r} · {t(`loads.asce7.system.${k}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.asce7.ui.periodRow')}</span>
      <select value={v.periodKey ?? defaults.periodKey} onchange={(e) => set({ periodKey: e.currentTarget.value })} data-testid="{id}-seismic-period">
        {#each Object.entries(PERIOD_PARAMETERS) as [k, p] (k)}<option value={k}>{t(`loads.asce7.period.${k}`)} · Ct = {p.ct}, x = {p.x}</option>{/each}
      </select></label>
  </div>
  <p class="pk-hint" data-testid="{id}-ecc">{t('loads.asce7.ui.torsion')}</p>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="{id}-seismic-x" />{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="{id}-seismic-y" />{axisName(1)}</label>
  </div>
</div>
