<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { PK_SITE_CLASSES, SEISMIC_DEFAULTS, riskOf, type PkSeismicInput, type PkSiteClass } from '../../../../lib/codes/pakistan/inputs';
  import { pkSpectrum } from '../../../../lib/codes/pakistan/bcp-spectrum';
  import { PERIOD_PARAMETERS, SYSTEMS, designCategory } from '../../../../lib/codes/asce7/seismic';

  let { value, onchange, codeInputs }: CodeInputProps<PkSeismicInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<PkSeismicInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const site = $derived(v.siteClass ?? SEISMIC_DEFAULTS.siteClass);
  const rc = $derived(riskOf({ codeInputs }));
  const sp = $derived(PK_SITE_CLASSES.includes(site) && v.ss !== undefined && v.s1 !== undefined && v.ss >= 0 && v.s1 >= 0 ? pkSpectrum(site, v.ss, v.s1, v.siteClass === undefined) : undefined);
</script>

<div class="al-sub" data-testid="pk-seismic-input">
  <span class="al-sub-title">{t('loads.pk.seismic.siteTitle')}<InfoTip text={t('loads.pk.seismic.siteHint')} /></span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">S<sub>S</sub> [g]</span>
      <input type="number" min="0" step="0.01" value={v.ss ?? ''} oninput={(e) => set({ ss: num(e) })} data-testid="pk-seismic-ss" /></label>
    <label class="al-field"><span class="al-label">S<sub>1</sub> [g]</span>
      <input type="number" min="0" step="0.01" value={v.s1 ?? ''} oninput={(e) => set({ s1: num(e) })} data-testid="pk-seismic-s1" /></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.asce7.ui.siteClass')}</span>
      <select value={site} onchange={(e) => set({ siteClass: e.currentTarget.value as PkSiteClass })} data-testid="pk-seismic-site">
        {#each PK_SITE_CLASSES as s (s)}<option value={s}>{s} · {t(`loads.pk.seismic.site.${s}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">T<sub>L</sub> [s]</span>
      <input type="number" min="1" step="1" value={v.tl ?? ''} placeholder={String(SEISMIC_DEFAULTS.tl)} oninput={(e) => set({ tl: num(e) })} data-testid="pk-seismic-tl" /></label>
  </div>
  {#if !sp}<p class="pk-warn" data-testid="pk-seismic-missing">{t('loads.pk.seismic.blocked.noSpectrum')}</p>
  {:else if sp === 'siteResponse'}<p class="pk-warn">{tp('loads.pk.seismic.blocked.siteResponse', { site })}</p>
  {:else}<p class="pk-hint" data-testid="pk-seismic-preview">{tp('loads.pk.seismic.preview', { fa: sp.fa.toFixed(2), fv: sp.fv.toFixed(2), sds: sp.sds.toFixed(3), sd1: sp.sd1.toFixed(3), sdc: designCategory(sp.sds, sp.sd1, v.s1 ?? 0, rc) })}</p>{/if}
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.asce7.ui.system')}<InfoTip text={t('loads.pk.seismic.systemHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.asce7.ui.systemRow')}</span>
      <select value={v.systemKey ?? SEISMIC_DEFAULTS.systemKey} onchange={(e) => set({ systemKey: e.currentTarget.value })} data-testid="pk-seismic-system">
        {#each Object.keys(SYSTEMS) as k (k)}<option value={k}>R = {SYSTEMS[k]!.r} · {t(`loads.asce7.system.${k}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.pk.seismic.systemY')}</span>
      <select value={v.systemKeyY ?? ''} onchange={(e) => set({ systemKeyY: e.currentTarget.value || undefined })} data-testid="pk-seismic-system-y">
        <option value="">{t('loads.tr.seismic.sameSystem')}</option>
        {#each Object.keys(SYSTEMS) as k (k)}<option value={k}>R = {SYSTEMS[k]!.r} · {t(`loads.asce7.system.${k}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.asce7.ui.periodRow')}</span>
      <select value={v.periodKey ?? SEISMIC_DEFAULTS.periodKey} onchange={(e) => set({ periodKey: e.currentTarget.value })} data-testid="pk-seismic-period">
        {#each Object.entries(PERIOD_PARAMETERS) as [k, p] (k)}<option value={k}>{t(`loads.asce7.period.${k}`)} · Ct = {p.ct}, x = {p.x}</option>{/each}
      </select></label>
  </div>
  <p class="pk-hint" data-testid="pk-ecc">{t('loads.asce7.ui.torsion')}</p>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="pk-seismic-x" />X</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="pk-seismic-y" />Y</label>
  </div>
</div>
