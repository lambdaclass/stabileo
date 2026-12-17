<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { SEISMIC_DEFAULTS, type Material, type NtcSeismicInput, type Redundancy, type SeismicZone } from '../../../../lib/codes/mexico/inputs';
  import { overstrength, qPrime } from '../../../../lib/codes/mexico/ntc-seismic';

  let { value, onchange }: CodeInputProps<NtcSeismicInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<NtcSeismicInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const ZONES: SeismicZone[] = ['A', 'B', 'C'];
  const QS = [1, 1.5, 2, 2.5, 3, 4];
  const MATERIALS: Material[] = ['concreteSteel', 'masonry', 'wood'];
  const K1: Redundancy[] = [1, 0.8, 1.25];
  const q = $derived(v.q ?? SEISMIC_DEFAULTS.q);
  const material = $derived(v.material ?? SEISMIC_DEFAULTS.material);
  const ready = $derived(!!v.zone && v.c !== undefined && v.c > 0 && v.k !== undefined && v.k > 0);
  const preview = $derived.by(() => {
    if (!ready) return null;
    const qp = qPrime(q, v.k!), { r } = overstrength(material, q, v.k1 ?? SEISMIC_DEFAULTS.k1);
    return { qp, r, coefficient: v.c! / (qp * r) };
  });
  const field = (key: 'a0' | 'c' | 'ta' | 'tb' | 'k', label: string) => ({ key, label });
  const PARAMS = [field('a0', 'a₀'), field('c', 'c'), field('ta', 'Ta [s]'), field('tb', 'Tb [s]'), field('k', 'k')];
</script>

<div class="al-sub" data-testid="ntc-seismic-input">
  <span class="al-sub-title">{t('loads.ntc.seismic.siteTitle')}<InfoTip text={t('loads.ntc.seismic.sasid')} /></span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">{t('loads.ntc.seismic.zone')}</span>
      <select value={v.zone ?? ''} onchange={(e) => set({ zone: (e.currentTarget.value || undefined) as SeismicZone | undefined })} data-testid="ntc-zone">
        <option value="">—</option>
        {#each ZONES as z (z)}<option value={z}>{t(`loads.ntc.seismic.zone${z}`)}</option>{/each}
      </select></label>
    {#each PARAMS as p (p.key)}
      <label class="al-field"><span class="al-label">{p.label}</span>
        <input type="number" min="0" step="0.01" value={v[p.key] ?? ''} oninput={(e) => set({ [p.key]: num(e) })} data-testid={`ntc-${p.key}`} /></label>
    {/each}
  </div>
  {#if !ready}<p class="pk-warn" data-testid="ntc-seismic-missing">{t(!v.zone ? 'loads.ntc.seismic.blocked.zone' : 'loads.ntc.seismic.blocked.spectrum')}</p>{/if}
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.ntc.seismic.systemTitle')}<InfoTip text={t('loads.ntc.seismic.hint')} /></span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">Q</span>
      <select value={String(q)} onchange={(e) => set({ q: Number(e.currentTarget.value) })} data-testid="ntc-q">
        {#each QS as x (x)}<option value={String(x)}>{x}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.ntc.seismic.material')}</span>
      <select value={material} onchange={(e) => set({ material: e.currentTarget.value as Material })} data-testid="ntc-material">
        {#each MATERIALS as m (m)}<option value={m}>{t(`loads.ntc.seismic.material.${m}`)}</option>{/each}
      </select></label>
    {#if material === 'concreteSteel'}
      <label class="al-field al-field-wide"><span class="al-label">k₁</span>
        <select value={String(v.k1 ?? SEISMIC_DEFAULTS.k1)} onchange={(e) => set({ k1: Number(e.currentTarget.value) as Redundancy })} data-testid="ntc-k1">
          {#each K1 as x (x)}<option value={String(x)}>{x} · {t(`loads.ntc.seismic.k1.${String(x).replace('.', '')}`)}</option>{/each}
        </select></label>
    {/if}
    <label class="pk-check"><input type="checkbox" checked={!!v.irregular} onchange={(e) => set({ irregular: e.currentTarget.checked })} data-testid="ntc-irregular" />{t('loads.ntc.seismic.irregular')}</label>
  </div>
  {#if preview}<p class="pk-hint" data-testid="ntc-seismic-preview">{tp('loads.ntc.seismic.preview', { qp: preview.qp.toFixed(3), r: preview.r.toFixed(3), coefficient: preview.coefficient.toFixed(4) })}</p>{/if}
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="ntc-seismic-x" />X</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="ntc-seismic-y" />Y</label>
  </div>
</div>
