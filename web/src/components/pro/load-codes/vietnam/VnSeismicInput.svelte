<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import type { GroundType, ImportanceClass, Occupancy, PeriodSystem } from '../../../../lib/codes/eurocode/inputs';
  import { AVG_THRESHOLD, GAMMA_I, SPECTRUM, designSpectrum, verticalOf } from '../../../../lib/codes/eurocode/seismic';
  import { GROUND_TYPES, PERIOD_SYSTEMS, SEISMIC_DEFAULTS, type VnSeismicInput } from '../../../../lib/codes/vietnam/inputs';
  import { europeanInput, importanceClass, seismicSite } from '../../../../lib/codes/vietnam/tcvn-seismic';
  import { districtsOf, seismicPlaceOf } from '../../../../lib/codes/vietnam/places';
  import Num from '../chile/ClNumber.svelte';
  import Place from './VnPlace.svelte';

  let { value, onchange, codeInputs }: CodeInputProps<VnSeismicInput> = $props();
  const v = $derived(value ?? {});
  const set = (patch: Partial<VnSeismicInput>) => onchange({ ...v, ...patch });
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const place = $derived(seismicPlaceOf(v.seismicPlace));
  const site = $derived(seismicSite(v));
  const cls = $derived(importanceClass(v, { codeInputs }));
  const CLASSES: readonly ImportanceClass[] = ['I', 'II', 'III', 'IV'];
  const missing = $derived(site.agR === undefined ? 'agR' : !v.groundType ? 'groundType' : !(v.q! >= 1) ? 'q' : null);
  const preview = $derived.by(() => {
    if (missing) return null;
    const p = SPECTRUM[site.spectrumType][v.groundType!], ag = GAMMA_I[cls] * site.agR!;
    return { ag: ag.toFixed(3), s: p.S, tb: p.TB, tc: p.TC, td: p.TD, sd: designSpectrum(p.TC, ag, p, v.q!).toFixed(3) };
  });
  const vertical = $derived(verticalOf(europeanInput(v, { codeInputs })));
</script>

<div class="al-sub" data-testid="vn-seismic-input">
  <span class="al-sub-title">{t('loads.vn.seismic.siteTitle')}<InfoTip text={t('loads.vn.seismic.siteHint')} /></span>
  <div class="al-grid">
    <Place value={v.seismicPlace} placesOf={districtsOf} testid="vn-seismic" onpick={(seismicPlace) => set(seismicPlace ? { seismicPlace, agR: undefined, spectrumType: undefined } : { seismicPlace })} />
    <Num label="a" sub="gR" unit="g" value={site.agR} disabled={!!place} onchange={(agR) => set({ agR })} testid="vn-seismic-agr" />
    <label class="al-field"><span class="al-label">{t('loads.ec.ui.spectrumType')}</span>
      <select value={String(site.spectrumType)} disabled={!!place} onchange={(e) => set({ spectrumType: Number(e.currentTarget.value) as 1 | 2 })} data-testid="vn-seismic-spectrum">
        <option value="1">{t('loads.ec.ui.type1')}</option><option value="2">{t('loads.ec.ui.type2')}</option>
      </select></label>
    <label class="al-field"><span class="al-label">{t('loads.ec.ui.groundType')}</span>
      <select value={v.groundType ?? ''} onchange={(e) => set({ groundType: (e.currentTarget.value || undefined) as GroundType | undefined })} data-testid="vn-seismic-ground">
        <option value="">{t('loads.ec.ui.choose')}</option>
        {#each GROUND_TYPES as g (g)}<option value={g}>{g}</option>{/each}
      </select></label>
  </div>
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.vn.seismic.structureTitle')}<InfoTip text={t('loads.vn.seismic.structureHint')} /></span>
  <div class="al-grid">
    <Num label="q" value={v.q} onchange={(q) => set({ q })} testid="vn-seismic-q" />
    <label class="al-field"><span class="al-label">{t('loads.ec.ui.importance')}</span>
      <select value={cls} onchange={(e) => set({ importance: e.currentTarget.value as ImportanceClass })} data-testid="vn-seismic-importance">
        {#each CLASSES as c (c)}<option value={c}>{t(`loads.vn.seismic.class.${c}`)} · γI = {GAMMA_I[c]}</option>{/each}
      </select></label>
    <Num label="T" sub="1" unit="s" value={v.t1} placeholder={t('loads.ec.ui.t1Auto')} onchange={(t1) => set({ t1 })} testid="vn-seismic-t1" />
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.ec.ui.periodSystem')}</span>
      <select value={v.periodSystem ?? SEISMIC_DEFAULTS.periodSystem} onchange={(e) => set({ periodSystem: e.currentTarget.value as PeriodSystem })} data-testid="vn-seismic-period">
        {#each PERIOD_SYSTEMS as s (s)}<option value={s}>{t(`loads.ec.period.${s}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.ec.ui.occupancy')}</span>
      <select value={v.occupancy ?? 'correlated'} onchange={(e) => set({ occupancy: e.currentTarget.value as Occupancy })}>
        <option value="correlated">{t('loads.ec.ui.correlated')}</option><option value="independent">{t('loads.ec.ui.independent')}</option>
      </select></label>
  </div>
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="vn-seismic-x" />{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="vn-seismic-y" />{axisName(1)}</label>
    <label class="pk-check"><input type="checkbox" checked={v.combine30 ?? true} onchange={(e) => set({ combine30: e.currentTarget.checked })} />{t('loads.ec.ui.combine30')}</label>
  </div>
  <label class="pk-check"><input type="checkbox" checked={vertical?.on ?? false} disabled={!vertical} onchange={(e) => set({ vertical: e.currentTarget.checked })} data-testid="vn-seismic-vertical" />{t('loads.ec.ui.vertical')}{#if vertical && vertical.avg > AVG_THRESHOLD}{` (avg = ${vertical.avg.toFixed(2)} g)`}{/if}</label>
  {#if missing}<p class="pk-warn" data-testid="vn-seismic-missing">{t(`loads.vn.seismic.blocked.${missing}`)}</p>
  {:else if preview}<p class="pk-hint" data-testid="vn-seismic-preview">{tp('loads.vn.seismic.preview', preview)}</p>{/if}
  {#if !dirs.x && !dirs.y}<p class="pk-warn">{t('loads.tr.noDirection')}</p>{/if}
</div>
