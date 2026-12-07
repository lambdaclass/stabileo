<script lang="ts">
  /**
   * The girder's workbench, docked under the model: its diagrams stacked along the span (the
   * stresses at transfer and in service against their limits, the factored moments against the
   * resistance, the shear against φVn, the effective prestress) and its checks, each with the
   * article it comes from. Slab and box decks show their lines' factored envelopes.
   */
  import { t, tp } from '../../../lib/i18n';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { bridgeData } from '../../../lib/bridge/apply';
  import { LIVE_LOAD, checkCitation, ecKey, symbolsOf } from '../../../lib/bridge/codes';
  import { toCsv } from '../../../lib/engine/result-tables';
  import { downloadResultText } from '../../../lib/export/provenance-attach';
  import BridgeChart, { type Series, type Limit } from './BridgeChart.svelte';
  import BridgeGirderPicker from './BridgeGirderPicker.svelte';
  import { ratioStatus } from '../../../lib/bridge/checks';
  import Hint from '../Hint.svelte';
  import { prestressedChecks } from '../../../lib/store/prestressed.svelte';
  import { STATION_HEAD, stationRows } from '../../../lib/prestressed/outputs';

  /** A prestressed girder of the model opened from Specifications, or else the bridge's girders. */
  const beam = $derived(bridgeUi.beam === null ? null : (prestressedChecks().find((b) => b.groupId === bridgeUi.beam) ?? null));
  const checks = $derived(beam ? (beam.check ? [beam.check] : []) : bridgeUi.checks);
  const r = $derived(beam ? null : bridgeUi.results);
  const c = $derived(beam ? beam.check : (checks[bridgeUi.focus] ?? null));
  const code = $derived(beam ? beam.beam.code : (bridgeData()?.spec.code ?? 'cirsoc801'));
  const supports = $derived(bridgeData()?.map.supportS ?? []);
  const sym = $derived(symbolsOf(code));

  const girder = $derived.by(() => {
    if (!c) return null;
    const xs = c.stations.map((s) => s.s);
    const st = c.stations;
    const lim = c.limits;
    return {
      xs,
      transfer: { series: [{ label: t('bridge.wb.top'), ys: st.map((s) => s.transfer.top), tone: 'a' }, { label: t('bridge.wb.bottom'), ys: st.map((s) => s.transfer.bot), tone: 'b' }] as Series[],
        limits: [{ label: t(ecKey('bridge.wb.limComp', code)), y: lim.transferComp, tone: 'bad' }, { label: t('bridge.wb.limTension'), y: lim.transferTension, tone: 'note' }] as Limit[] },
      service: { series: [
        { label: t('bridge.wb.topPerm'), ys: st.map((s) => s.perm.top), tone: 'a' },
        { label: t('bridge.wb.botPerm'), ys: st.map((s) => s.perm.bot), tone: 'b' },
        { label: t('bridge.wb.topTotal'), ys: st.map((s) => s.total.topMin), tone: 'a', dashed: true },
        { label: t('bridge.wb.botTotal'), ys: st.map((s) => s.total.botMin), tone: 'b', dashed: true },
        { label: t(ecKey('bridge.wb.serviceIII', code)), ys: st.map((s) => s.serviceIII), tone: 'c' },
      ] as Series[], limits: [{ label: t(ecKey('bridge.wb.limPerm', code)), y: lim.perm, tone: 'warn' }, { label: t(ecKey('bridge.wb.limTotal', code)), y: lim.total, tone: 'bad' }, { label: t(ecKey('bridge.wb.limServiceTension', code)), y: lim.tension, tone: 'note' }] as Limit[] },
      flexure: [
        { label: `${sym.mu}+`, ys: st.map((s) => s.mu.pos), tone: 'a' },
        { label: `${sym.mr}+`, ys: st.map((s) => s.mr.pos), tone: 'd' },
        { label: `${sym.mu}−`, ys: st.map((s) => s.mu.neg), tone: 'b' },
        { label: `${sym.mr}−`, ys: st.map((s) => (s.mr.neg === null ? null : -s.mr.neg)), tone: 'd', dashed: true },
      ] as Series[],
      shear: [{ label: sym.vu, ys: st.map((s) => s.vu), tone: 'b' }, { label: sym.vr, ys: st.map((s) => s.vr), tone: 'd' }] as Series[],
      prestress: [{ label: 'Pe', ys: st.map((s) => s.pe), tone: 'c' }] as Series[],
    };
  });

  const line = $derived.by(() => {
    if (c || !r) return null;
    const l = r.lines[Math.min(bridgeUi.focus, r.lines.length - 1)];
    const spec = bridgeData()?.spec;
    if (!l || !spec) return null;
    const f = LIVE_LOAD[spec.code].factors.strengthI;
    const dead = (s: (typeof l.stations)[number], q: 'm' | 'v', keys: Array<'DC1' | 'DC2' | 'DC3' | 'DW'>) => keys.reduce((n, k) => n + (s.dead[k][q] ?? 0), 0);
    const fact = (s: (typeof l.stations)[number], q: 'm' | 'v', side: 1 | -1) => {
      const dc = dead(s, q, ['DC1', 'DC2', 'DC3']), dw = dead(s, q, ['DW']), ll = side > 0 ? (s.ll[q]?.max ?? 0) : (s.ll[q]?.min ?? 0);
      return (dc * side > 0 ? f.dcMax : f.dcMin) * dc + (dw * side > 0 ? f.dwMax : f.dwMin) * dw + f.ll * ll;
    };
    const per = l.kind === 'strip' ? 1 / l.width : 1;
    return {
      l, xs: l.stations.map((s) => s.s), per,
      m: [{ label: `${sym.mu}+`, ys: l.stations.map((s) => fact(s, 'm', 1) * per), tone: 'a' }, { label: `${sym.mu}−`, ys: l.stations.map((s) => fact(s, 'm', -1) * per), tone: 'b' }] as Series[],
      v: [{ label: `${sym.vu}+`, ys: l.stations.map((s) => fact(s, 'v', 1) * per), tone: 'a' }, { label: `${sym.vu}−`, ys: l.stations.map((s) => fact(s, 'v', -1) * per), tone: 'b' }] as Series[],
    };
  });

  function exportCsv() {
    if (!c) return;
    const head = STATION_HEAD, rows = stationRows(c);
    void downloadResultText(toCsv(head, rows), beam ? `${beam.name.replace(/[^\p{L}\p{N} ._-]+/gu, '_').replace(/^\.+/, '') || 'girder'}.csv` : c.span < 0 ? `${c.kind}-${c.line + 1}.csv` : `girder-${c.line + 1}-span-${c.span + 1}.csv`, 'text/csv');
  }
</script>

<section class="wb" data-testid="bridge-workbench" aria-label={t('bridge.wb.title')} data-keeps-keys>
  <header class="wb-head">
    <strong>{t('bridge.wb.title')}</strong>{#if beam}<span data-testid="bridge-wb-beam">{beam.name}</span>{/if}
    {#if checks.length}
      {#if c?.losses}<span class="wb-meta">{tp('bridge.wb.meta', { L: c.length.toFixed(2), fpe: c.losses.fpe.toFixed(0) })}</span>{/if}
      {#if c?.rating}<span class="wb-meta" data-testid="bridge-wb-rf">RF {c.rating.inventory.toFixed(2)} / {c.rating.operating.toFixed(2)}</span>{/if}
      <button class="pk-btn" onclick={exportCsv} data-testid="bridge-wb-csv">{t('bridge.wb.csv')}</button>
    {/if}
    <span class="pk-grow"></span>
    {#if !beam && !bridgeUi.current && r}<span class="pk-warn">{t('bridge.results.stale')}</span>{/if}
    <button class="pk-btn pk-btn-icon" onclick={() => (bridgeUi.dock = false)} aria-label={t('bridge.wb.close')} data-testid="bridge-wb-close">×</button>
  </header>
  <div class="wb-body">
    {#if !beam && checks.length}<BridgeGirderPicker />{/if}
    {#if girder && c}
      <div class="wb-charts">
        {#if c.prestressed}
          <BridgeChart title={t('bridge.wb.transfer')} unit="MPa" xs={girder.xs} series={girder.transfer.series} limits={girder.transfer.limits} testid="bridge-chart-transfer" />
          <BridgeChart title={t('bridge.wb.service')} unit="MPa" xs={girder.xs} series={girder.service.series} limits={girder.service.limits} testid="bridge-chart-service" />
        {/if}
        <BridgeChart title={t(ecKey('bridge.wb.flexure', code))} unit="kN·m" xs={girder.xs} series={girder.flexure} testid="bridge-chart-flexure" />
        <BridgeChart title={t(ecKey('bridge.wb.shear', code))} unit="kN" xs={girder.xs} series={girder.shear} testid="bridge-chart-shear" />
        {#if c.prestressed}<BridgeChart title={t('bridge.wb.prestress')} unit="kN" xs={girder.xs} series={girder.prestress} testid="bridge-chart-prestress" />{/if}
      </div>
      <table class="wb-t" data-testid="bridge-wb-checks">
        <thead><tr><th>{t('bridge.wb.check')}</th><th>{t('bridge.wb.demand')}</th><th>{t('bridge.wb.capacity')}</th><th>η</th><th>s (m)</th></tr></thead>
        <tbody>
          {#each c.rows as row (row.key)}
            <tr>
              <td>{t(`bridge.check.${row.key}`)} <span class="wb-art">{checkCitation(code, row.key, c.kind)}</span></td>
              <td>{row.demand.toFixed(row.unit === 'MPa' ? 2 : 0)} {row.unit === 'kNm' ? 'kN·m' : row.unit}</td>
              <td>{row.capacity.toFixed(row.unit === 'MPa' ? 2 : 0)}</td>
              <td><span class="wb-r {ratioStatus(row.ratio, row.key)}">{Number.isFinite(row.ratio) ? row.ratio.toFixed(2) : '∞'}</span></td>
              <td>{row.s.toFixed(1)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {:else if line}
      <div class="wb-charts">
        <select value={bridgeUi.focus} onchange={(e) => (bridgeUi.focus = Number(e.currentTarget.value))} data-testid="bridge-wb-line">
          {#each r?.lines ?? [] as l, i (i)}<option value={i}>{t(`bridge.line.${l.kind}`)} {l.t.toFixed(2)}</option>{/each}
        </select>
        <BridgeChart title={t(ecKey('bridge.wb.lineMoment', code))} unit={line.l.kind === 'strip' ? 'kN·m/m' : 'kN·m'} xs={line.xs} series={line.m} marks={supports} testid="bridge-chart-line-m" />
        <BridgeChart title={t(ecKey('bridge.wb.lineShear', code))} unit={line.l.kind === 'strip' ? 'kN/m' : 'kN'} xs={line.xs} series={line.v} marks={supports} testid="bridge-chart-line-v" />
      </div>
    {:else}
      <Hint text={t(beam?.problem === 'chain' ? 'prestressed.chain' : 'bridge.results.none')} />
    {/if}
  </div>
</section>

<style>
  .wb { display: flex; flex-direction: column; height: 340px; min-height: 0; border-top: 1px solid var(--st-hair-strong); background: var(--st-surface); }
  .wb-head { display: flex; align-items: center; gap: 8px; padding: 4px 8px; font-size: 0.72rem; border-bottom: 1px solid var(--st-hair); flex-wrap: wrap; }
  .wb-meta { color: var(--st-text-3); font-size: 0.66rem; }
  .wb-body { display: flex; gap: 10px; padding: 6px 8px; overflow: auto; min-height: 0; flex: 1; }
  .wb-charts { flex: 3; min-width: 0; }
  .wb-t { flex: 2; align-self: flex-start; border-collapse: collapse; font-size: 0.66rem; min-width: 18rem; }
  .wb-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 2px 4px; }
  .wb-t td { padding: 2px 4px; border-top: 1px solid var(--st-hair); }
  .wb-art { display: block; color: var(--st-text-3); font-size: 0.6rem; }
  .wb-r { font-family: var(--st-mono); }
  .wb-r.ok { color: var(--st-ok); }
  .wb-r.near { color: var(--st-warn); }
  .wb-r.fail { color: var(--st-danger); font-weight: 600; }
  @media (max-width: 900px) { .wb-body { flex-direction: column; } .wb { height: 60vh; } }
</style>
