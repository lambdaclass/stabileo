<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  import { t } from '../../../lib/i18n';
  import { DUCTILITIES_103, EDITIONS_103, MECHANISMS_103, R_RANGE_103, T1_RANGE_103, clauses103, type Ductility103, type Edition103, type Mechanism103 } from '../../../lib/codes/inpres103/basis';
  import { modelStore } from '../../../lib/store';
  import { patchInpres103, setSeismicBasis } from '../../../lib/store/inpres103-settings';
  import { inpres103Settings } from '../../../lib/store/rc-sheets.svelte';

  const s = $derived.by(() => { void modelStore.designData; return inpres103Settings(); });
  const cl = $derived(s && clauses103(s));

  function setNumber(key: 'r' | 't1', range: { min: number; max: number }, input: HTMLInputElement) {
    const raw = input.value.trim(), v = Number(raw.replace(',', '.'));
    if (raw === '' ? s?.[key] === undefined : v === s?.[key]) return;
    if (raw === '') patchInpres103({ [key]: undefined });
    else if (Number.isFinite(v) && v >= range.min && v <= range.max) patchInpres103({ [key]: v });
    else input.value = s?.[key] === undefined ? '' : String(s[key]);
  }
</script>

<div class="iq" data-testid="dd-inpres103">
  <label><span>{t('designData.inpres103')}<InfoTip text={t('designData.inpres103.hint')} /></span>
    <select value={s?.edition ?? 'aci'} onchange={(e) => setSeismicBasis(e.currentTarget.value as Edition103 | 'aci')} data-testid="dd-inpres103-basis">
      {#each EDITIONS_103 as e (e)}<option value={e}>{t(`designData.inpres103.basis.${e}`)}</option>{/each}
      <option value="aci">{t('designData.inpres103.basis.aci')}</option>
    </select>
  </label>
  {#if s && cl}
    <label><span>{t('designData.inpres103.ductility')}<InfoTip text={t('designData.inpres103.ductility.hint')} /></span>
      <select value={s.ductility} onchange={(e) => patchInpres103({ ductility: e.currentTarget.value as Ductility103 })} data-testid="dd-inpres103-ductility">
        {#each DUCTILITIES_103 as x (x)}<option value={x}>{t(`designData.inpres103.ductility.${x}`)}</option>{/each}
      </select>
    </label>
    <label><span>{t('designData.inpres103.mechanism')}<InfoTip text={t('designData.inpres103.mechanism.hint')} /></span>
      <select value={s.mechanism} onchange={(e) => patchInpres103({ mechanism: e.currentTarget.value as Mechanism103 })} data-testid="dd-inpres103-mechanism">
        {#each MECHANISMS_103 as x (x)}<option value={x}>{t(`designData.inpres103.mechanism.${x}`)}</option>{/each}
      </select>
    </label>
    <label><span>{t('designData.inpres103.r')} <em>{s.edition === '2021' ? 'R' : 'μ'}</em><InfoTip text={t('designData.inpres103.r.hint')} /></span>
      <input type="number" min={R_RANGE_103.min} max={R_RANGE_103.max} step="0.5" value={s.r ?? ''} placeholder="—" onchange={(e) => setNumber('r', R_RANGE_103, e.currentTarget)} data-testid="dd-inpres103-r" />
    </label>
    <label><span>{t('designData.inpres103.t1')} <em>T₁ (s)</em><InfoTip text={t('designData.inpres103.t1.hint')} /></span>
      <input type="number" min={T1_RANGE_103.min} max={T1_RANGE_103.max} step="0.05" value={s.t1 ?? ''} placeholder="—" onchange={(e) => setNumber('t1', T1_RANGE_103, e.currentTarget)} data-testid="dd-inpres103-t1" />
    </label>
    <span class="iq-cl">{cl.beam.shear}, {cl.column.moment}, {cl.column.omega}, {cl.joint.shear}</span>
  {/if}
</div>

<style>
  .iq { display: grid; gap: 5px; margin: 6px 0 2px; }
  label { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 8px; font-size: 0.72rem; color: var(--st-text-2); }
  label > span { display: inline-flex; align-items: center; gap: 4px; }
  label:first-child > span { font-weight: 600; color: var(--st-text); }
  em { font-style: normal; font-family: var(--st-mono); }
  select { max-width: 100%; font-size: 0.72rem; }
  input { width: 4.5rem; font-size: 0.72rem; }
  .iq-cl { font-size: 0.64rem; font-family: var(--st-mono); color: var(--st-text-2); }
</style>
