<script lang="ts">
  import { fmtAt, fmtSmall, smallUnit, toQ, toSmall, unitQ } from '../../lib/store/display-units.svelte';
  import InfoTip from '../InfoTip.svelte';
  import { downloadResultText } from '../../lib/export/provenance-attach';
  /**
   * Member deflections relative to the chord: under service loads, or for the result set on
   * screen.
   *
   * "Service" is what the deflection check reads (`store/service-deflection.ts`), so this table
   * and the verification never disagree. "On screen" answers the question for whatever case,
   * combination or envelope member the viewport shows.
   */
  import { modelStore, resultsStore, uiStore } from '../../lib/store';
  import { t, tp } from '../../lib/i18n';
  import { caseSumRefusalText } from '../../lib/store/case-sum';
  import { activeTranslator } from '../../lib/i18n/engine-text';
  import { serviceSets, serviceDeflections, memberSpans } from '../../lib/store/service-deflection';
  import { deflectionChecks } from '../../lib/store/serviceability';
  import { deflectionCell, deflectionCsvRow, deflectionTableRows } from '../../lib/store/deflection-table';
  import ProDeflectionLimits from './ProDeflectionLimits.svelte';
  import { toCsv } from '../../lib/engine/result-tables';

  let source = $state<'service' | 'shown'>('service');
  const ROW_CAP = 2000;

  const svc = $derived(serviceSets());
  const run = $derived(source === 'service' ? deflectionChecks() : null);
  const rows = $derived.by(() => {
    const ids = [...modelStore.elements.values()].filter((e) => e.type === 'frame').map((e) => e.id);
    const shown = resultsStore.results3D;
    const sets = source === 'service' ? svc.sets : shown ? [{ id: 0, name: '', results: shown }] : [];
    return deflectionTableRows(serviceDeflections(ids, sets).values(), run, memberSpans);
  });
  const cellOf = (r: { span: number[]; d?: { cantilever?: boolean } }) => (run ? deflectionCell(run, r.span, r.d?.cantilever, activeTranslator) : { kind: 'none' as const });
  const mm = (m: number) => fmtSmall(m);
  const spanOver = (L: number, d: number) => (d > 0 ? `L/${Math.round(L / d)}` : 'L/∞');
  const spanLabel = (ids: number[]) => (ids.length > 1 ? `${ids[0]}–${ids[ids.length - 1]} (${ids.length})` : String(ids[0]));
  function pick(ids: number[]) {
    uiStore.selectMode = 'elements';
    ids.forEach((id, i) => uiStore.selectElement(id, i > 0));
  }

  function csv() {
    void downloadResultText(toCsv(
      [t('pro.elemLabel'), `L (${unitQ('length')})`, `δ (${smallUnit()})`, `x (${unitQ('length')})`, 'L/δ', `δy (${smallUnit()})`, `δz (${smallUnit()})`, t('tables.source'), t('defl.cantilever'), t('defl.limits.rule'), t('defl.limits.direction'), t('defl.limits.ratio')],
      rows.map((r) => deflectionCsvRow(r, cellOf(r), activeTranslator, (m) => toQ(m, 'length'), toSmall)),
    ), 'deflections.csv', 'text/csv;charset=utf-8');
  }
</script>

<ProDeflectionLimits />
<div class="dt-bar">
  <div class="pk-tabs">
  <button class:on={source === 'service'} onclick={() => (source = 'service')} data-testid="defl-src-service">{t('defl.service')}</button>
  <button class:on={source === 'shown'} onclick={() => (source = 'shown')} data-testid="defl-src-shown">{t('tables.mode.current')}</button>
  </div>
  {#if source === 'service'}
    {#if svc.basis === 'refused'}
      <span class="dt-basis dt-refused" data-testid="defl-refused">{tp('pro.deflBasisRefused', { names: svc.names.join(' + ') || '—', reason: svc.refusal ? caseSumRefusalText(svc.refusal) : '' })}</span>
    {:else}
      <span class="dt-basis">{svc.basis === 'service' ? tp('pro.deflBasisService', { names: svc.names.join(', ') }) : t(`pro.deflBasis.${svc.basis}`)}</span>
    {/if}
  {/if}
  <button class="pk-btn dt-csv" onclick={csv}>CSV</button>
</div>
<div class="pro-res-table-wrap">
  <table class="pro-res-table" data-testid="defl-table">
    <thead><tr><th>{t('pro.elemLabel')}<InfoTip text={t('defl.note')} /></th><th>L ({unitQ('length')})</th><th>δ ({smallUnit()})</th><th>x ({unitQ('length')})</th><th>L/δ</th><th>δy ({smallUnit()})</th><th>δz ({smallUnit()})</th>{#if source === 'service'}<th>{t('tables.source')}</th><th title={t('defl.checkHintTable')}>{t('defl.limits.rule')}</th><th>%</th>{/if}</tr></thead>
    <tbody>
      {#each rows.slice(0, ROW_CAP) as r (r.id)}
        <tr onclick={() => pick(r.span)} style="cursor:pointer">
          <td class="col-id" title={r.span.length > 1 ? tp('defl.spanOf', { ids: r.span.join(', ') }) : undefined}>{spanLabel(r.span)}</td>
          {#if r.d}
            <td class="col-num">{fmtAt(r.d.L, 'length', 2)}{#if r.d.cantilever}<span class="dt-cant" title={t('defl.cantileverHint')}> ⌐</span>{/if}</td>
            <td class="col-num">{mm(r.d.max)}</td>
            <td class="col-num">{fmtAt(r.d.x, 'length', 2)}</td>
            <td class="col-num">{spanOver(r.d.L, r.d.max)}</td>
            <td class="col-num">{mm(r.d.maxV)}</td>
            <td class="col-num">{mm(r.d.maxW)}</td>
          {:else}
            {#each [0, 1, 2, 3, 4, 5] as k (k)}<td class="col-num">—</td>{/each}
          {/if}
          {#if source === 'service'}
            {@const c = cellOf(r)}
            <td class="dt-src">{r.d?.setName || '—'}</td>
            {#if c.kind === 'check'}
              <td class="dt-src">{`${c.rule} · ${t(`defl.limits.dirShort.${c.direction}`)}`}</td>
              <td class="dt-{c.status}" title={`${c.family} · δ total ${mm(c.deltaTotal)} ${smallUnit()} / ${mm(c.limit)} ${smallUnit()}`} data-testid="defl-ratio-{r.id}">{`${(c.ratio * 100).toFixed(0)} %`}</td>
            {:else if c.kind === 'unverified'}
              <td class="dt-src">—</td>
              <td class="dt-fail" title={c.reason} data-testid="defl-ratio-{r.id}" data-unverified="1">{t('defl.unverified')}: {c.reason}</td>
            {:else}
              <td class="dt-src">—</td>
              <td class="dt-src" title={t('defl.notChecked')} data-testid="defl-ratio-{r.id}">—</td>
            {/if}
          {/if}
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .dt-bar { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 4px 0 6px; }
  .dt-basis { font-size: 0.62rem; color: var(--st-text-3); }
  .dt-refused { color: var(--st-danger); }
  .dt-csv { margin-left: auto; min-height: 22px; padding: 0.1rem 0.5rem; font-size: 0.62rem; }
  .dt-src { font-size: 0.62rem; color: var(--st-text-3); white-space: nowrap; }
  .dt-note { margin: 4px 0; font-size: 0.62rem; color: var(--st-text-3); }
  .dt-cant { color: var(--st-text-3); }
  .dt-ok { color: var(--st-ok); }
  .dt-warn { color: var(--st-warn); }
  .dt-fail { color: var(--st-danger); }
</style>
