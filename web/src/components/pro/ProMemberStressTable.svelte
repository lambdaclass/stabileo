<script lang="ts">
  import { fmtAt, toQ, unitQ } from '../../lib/store/display-units.svelte';
  import InfoTip from '../InfoTip.svelte';
  import { downloadResultText } from '../../lib/export/provenance-attach';
  /**
   * Signed normal stress along the members of the result set on screen: at each station, the
   * largest tension and the largest compression on the cross-section (`engine/member-stresses.ts`).
   * Sorted by the largest magnitude, narrowed to the selection if wanted, exportable.
   */
  import { modelStore, resultsStore, uiStore } from '../../lib/store';
  import { t, tp } from '../../lib/i18n';
  import { toCsv } from '../../lib/engine/result-tables';
  import { memberStationStresses, type StationStress } from '../../lib/engine/member-stresses';
  import { memberStressReader } from '../../lib/engine/member-stress-reader';

  const ROW_CAP = 2000;
  let stations = $state(5);
  let onlySelection = $state(false);

  const rows = $derived.by(() => {
    const r = resultsStore.results3D;
    if (!r) return [];
    const read = memberStressReader(modelStore.sections);
    const sel = onlySelection ? uiStore.selectedElements : null;
    const out: StationStress[] = [];
    for (const ef of r.elementForces) {
      if (sel && !sel.has(ef.elementId)) continue;
      const e = modelStore.elements.get(ef.elementId);
      if (!e) continue;
      const m = read(e);
      if (m) out.push(...memberStationStresses(ef, m, stations));
    }
    const size = (s: StationStress) => (s.basis === 'none' ? Infinity : Math.max(Math.abs(s.sigmaMax), Math.abs(s.sigmaMin)));
    return out.sort((a, b) => (size(a) === size(b) ? 0 : size(b) - size(a)));
  });
  const unread = $derived.by(() => {
    const r = resultsStore.results3D;
    if (!r) return 0;
    const read = new Set(rows.map((x) => x.elementId));
    return r.elementForces.filter((f) => (!onlySelection || uiStore.selectedElements.has(f.elementId)) && !read.has(f.elementId)).length;
  });

  const fmt = (v: number) => (Math.abs(v) < 5e-4 ? '0' : fmtAt(v, 'stress', 2));
  function csv() {
    void downloadResultText(toCsv([t('pro.elemLabel'), `x (${unitQ('length')})`, `${t('mstress.tension')} (${unitQ('stress')})`, `${t('mstress.compression')} (${unitQ('stress')})`, t('mstress.basis')],
      rows.map((r) => [r.elementId, toQ(r.x, 'length'), ...(r.basis === 'none' ? ['', ''] : [toQ(r.sigmaMax, 'stress'), toQ(r.sigmaMin, 'stress')]), r.basis])), 'member-stresses.csv', 'text/csv;charset=utf-8');
  }
  function pick(id: number) { uiStore.selectMode = 'elements'; uiStore.selectElement(id, false); }
</script>

<div class="ms-bar" data-testid="member-stress">
  <label>{t('tables.stations')}
    <select bind:value={stations} data-testid="ms-stations">{#each [3, 5, 9, 17] as n (n)}<option value={n}>{n}</option>{/each}</select>
  </label>
  <label><input type="checkbox" bind:checked={onlySelection} /> {t('tables.range.selection')}</label>
  <button class="pk-btn ms-csv" onclick={csv}>CSV</button>
</div>
<div class="pro-res-table-wrap">
  <table class="pro-res-table" data-testid="ms-table">
    <thead><tr><th>{t('pro.elemLabel')}<InfoTip text={t('mstress.note')} /></th><th>x ({unitQ('length')})</th><th>{t('mstress.tension')} ({unitQ('stress')})</th><th>{t('mstress.compression')} ({unitQ('stress')})</th></tr></thead>
    <tbody>
      {#each rows.slice(0, ROW_CAP) as r, i (i)}
        <tr onclick={() => pick(r.elementId)} style="cursor:pointer" title={r.basis === 'bounds' ? t('mstress.boundsHint') : r.basis === 'none' ? t('mstress.noOutline') : undefined}>
          <td class="col-id">{r.elementId}{r.basis === 'bounds' ? ' *' : ''}</td>
          <td class="col-num">{fmtAt(r.x, 'length', 2)}</td>
          <td class="col-num ms-t">{r.basis === 'none' ? '—' : fmt(Math.max(0, r.sigmaMax))}</td>
          <td class="col-num ms-c">{r.basis === 'none' ? '—' : fmt(Math.min(0, r.sigmaMin))}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  {#if rows.length > ROW_CAP}<p class="ms-note">{tp('tables.capped', { shown: ROW_CAP, total: rows.length })}</p>{/if}
  {#if unread > 0}<p class="ms-note">{tp('mstress.unread', { n: unread })}</p>{/if}
</div>

<style>
  .ms-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin: 4px 0 6px; font-size: 0.62rem; color: var(--st-text-2); }
  .ms-bar label { display: inline-flex; gap: 4px; align-items: center; }
  .ms-csv { margin-left: auto; min-height: 22px; padding: 0.1rem 0.5rem; font-size: 0.62rem; }
  .ms-note { margin: 4px 0; font-size: 0.62rem; color: var(--st-text-3); }
</style>
