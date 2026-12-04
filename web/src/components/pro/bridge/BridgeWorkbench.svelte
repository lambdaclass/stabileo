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
  import { LIVE_LOAD } from '../../../lib/bridge/codes';
  import { toCsv } from '../../../lib/engine/result-tables';
  import { downloadResultText } from '../../../lib/export/provenance-attach';
  import BridgeChart, { type Series, type Limit } from './BridgeChart.svelte';
  import Hint from '../Hint.svelte';

  const checks = $derived(bridgeUi.checks);
  const r = $derived(bridgeUi.results);
  const c = $derived(checks[bridgeUi.focus] ?? null);
  const supports = $derived(bridgeData()?.map.supportS ?? []);
  const ARTICLE: Record<string, string> = {
    strandJack: '5.9.3', strandService: '5.9.3', transferComp: '5.9.4.1.1', transferTension: '5.9.4.1.2',
    servicePerm: '5.9.4.2.1', serviceTotal: '5.9.4.2.1', deckTotal: '5.9.4.2.1', serviceTension: '5.9.4.2.2',
    flexure: '5.7.3.2', minSteel: '5.7.3.3.2', flexureNeg: '5.7.3.2', shear: '5.8.3.4.3',
  };
  const status = (ratio: number) => (ratio > 1 + 1e-9 ? 'fail' : ratio > 0.9 ? 'near' : 'ok');

  const girder = $derived.by(() => {
    if (!c) return null;
    const xs = c.stations.map((s) => s.s);
    const st = c.stations;
    const lim = c.limits;
    return {
      xs,
      transfer: { series: [{ label: t('bridge.wb.top'), ys: st.map((s) => s.transfer.top), tone: 'a' }, { label: t('bridge.wb.bottom'), ys: st.map((s) => s.transfer.bot), tone: 'b' }] as Series[],
        limits: [{ label: t('bridge.wb.limComp'), y: lim.transferComp, tone: 'bad' }, { label: t('bridge.wb.limTension'), y: lim.transferTension, tone: 'bad' }] as Limit[] },
      service: { series: [
        { label: t('bridge.wb.topPerm'), ys: st.map((s) => s.perm.top), tone: 'a' },
        { label: t('bridge.wb.botPerm'), ys: st.map((s) => s.perm.bot), tone: 'b' },
        { label: t('bridge.wb.topTotal'), ys: st.map((s) => s.total.topMin), tone: 'a', dashed: true },
        { label: t('bridge.wb.botTotal'), ys: st.map((s) => s.total.botMin), tone: 'b', dashed: true },
        { label: t('bridge.wb.serviceIII'), ys: st.map((s) => s.serviceIII), tone: 'c' },
      ] as Series[], limits: [{ label: t('bridge.wb.limPerm'), y: lim.perm, tone: 'warn' }, { label: t('bridge.wb.limTotal'), y: lim.total, tone: 'bad' }, { label: t('bridge.wb.limServiceTension'), y: lim.tension, tone: 'bad' }] as Limit[] },
      flexure: [
        { label: 'Mu+', ys: st.map((s) => s.mu.pos), tone: 'a' },
        { label: 'φMn+', ys: st.map((s) => s.mr.pos), tone: 'd' },
        { label: 'Mu−', ys: st.map((s) => s.mu.neg), tone: 'b' },
        { label: 'φMn−', ys: st.map((s) => (s.mr.neg === null ? null : -s.mr.neg)), tone: 'd', dashed: true },
      ] as Series[],
      shear: [{ label: 'Vu', ys: st.map((s) => s.vu), tone: 'b' }, { label: 'φVn', ys: st.map((s) => s.vr), tone: 'd' }] as Series[],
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
      m: [{ label: 'Mu+', ys: l.stations.map((s) => fact(s, 'm', 1) * per), tone: 'a' }, { label: 'Mu−', ys: l.stations.map((s) => fact(s, 'm', -1) * per), tone: 'b' }] as Series[],
      v: [{ label: 'Vu+', ys: l.stations.map((s) => fact(s, 'v', 1) * per), tone: 'a' }, { label: 'Vu−', ys: l.stations.map((s) => fact(s, 'v', -1) * per), tone: 'b' }] as Series[],
    };
  });

  function exportCsv() {
    if (!c) return;
    const head = ['s (m)', 'Pe (kN)', 'e (m)', 'σt top', 'σt bot', 'σ perm top', 'σ perm bot', 'σ min top', 'σ min bot', 'σ III bot', 'Mu+ (kNm)', 'φMn+ (kNm)', 'Mu− (kNm)', 'φMn− (kNm)', 'Vu (kN)', 'φVn (kN)'];
    const rows = c.stations.map((s) => [s.s, s.pe, s.e, s.transfer.top, s.transfer.bot, s.perm.top, s.perm.bot, s.total.topMin, s.total.botMin, s.serviceIII, s.mu.pos, s.mr.pos, s.mu.neg, s.mr.neg ?? '', s.vu ?? '', s.vr ?? ''].map((v) => (typeof v === 'number' ? Number(v.toFixed(3)) : v)));
    void downloadResultText(toCsv(head, rows), c.span < 0 ? `${c.kind}-${c.line + 1}.csv` : `girder-${c.line + 1}-span-${c.span + 1}.csv`, 'text/csv');
  }
</script>

<section class="wb" data-testid="bridge-workbench" aria-label={t('bridge.wb.title')}>
  <header class="wb-head">
    <strong>{t('bridge.wb.title')}</strong>
    {#if checks.length}
      <select value={bridgeUi.focus} onchange={(e) => (bridgeUi.focus = Number(e.currentTarget.value))} data-testid="bridge-wb-girder">
        {#each checks as k, i (i)}<option value={i}>{k.kind === 'girder' ? tp('bridge.wb.girderSpan', { g: k.line + 1, s: k.span + 1 }) : `${t(`bridge.line.${k.kind}`)} ${k.t.toFixed(2)}`}</option>{/each}
      </select>
      {#if c?.losses}<span class="wb-meta">{tp('bridge.wb.meta', { L: c.length.toFixed(2), fpe: c.losses.fpe.toFixed(0) })}</span>{/if}
      {#if c?.rating}<span class="wb-meta" data-testid="bridge-wb-rf">RF {c.rating.inventory.toFixed(2)} / {c.rating.operating.toFixed(2)}</span>{/if}
      <button class="pk-btn" onclick={exportCsv} data-testid="bridge-wb-csv">{t('bridge.wb.csv')}</button>
    {:else if r}
      <select value={bridgeUi.focus} onchange={(e) => (bridgeUi.focus = Number(e.currentTarget.value))} data-testid="bridge-wb-line">
        {#each r.lines as l, i (i)}<option value={i}>{t(`bridge.line.${l.kind}`)} {l.t.toFixed(2)}</option>{/each}
      </select>
    {/if}
    <span class="pk-grow"></span>
    {#if !bridgeUi.current && r}<span class="pk-warn">{t('bridge.results.stale')}</span>{/if}
    <button class="pk-btn pk-btn-icon" onclick={() => (bridgeUi.dock = false)} aria-label={t('bridge.wb.close')} data-testid="bridge-wb-close">×</button>
  </header>
  <div class="wb-body">
    {#if girder && c}
      <div class="wb-charts">
        {#if c.prestressed}
          <BridgeChart title={t('bridge.wb.transfer')} unit="MPa" xs={girder.xs} series={girder.transfer.series} limits={girder.transfer.limits} testid="bridge-chart-transfer" />
          <BridgeChart title={t('bridge.wb.service')} unit="MPa" xs={girder.xs} series={girder.service.series} limits={girder.service.limits} testid="bridge-chart-service" />
        {/if}
        <BridgeChart title={t('bridge.wb.flexure')} unit="kN·m" xs={girder.xs} series={girder.flexure} testid="bridge-chart-flexure" />
        <BridgeChart title={t('bridge.wb.shear')} unit="kN" xs={girder.xs} series={girder.shear} testid="bridge-chart-shear" />
        {#if c.prestressed}<BridgeChart title={t('bridge.wb.prestress')} unit="kN" xs={girder.xs} series={girder.prestress} testid="bridge-chart-prestress" />{/if}
      </div>
      <table class="wb-t" data-testid="bridge-wb-checks">
        <thead><tr><th>{t('bridge.wb.check')}</th><th>{t('bridge.wb.demand')}</th><th>{t('bridge.wb.capacity')}</th><th>η</th><th>s (m)</th></tr></thead>
        <tbody>
          {#each c.rows as row (row.key)}
            <tr>
              <td>{t(`bridge.check.${row.key}`)} <span class="wb-art">CIRSOC 802 {row.key === 'shear' && c.kind !== 'girder' ? '5.8.3.4.1' : ARTICLE[row.key]}</span></td>
              <td>{row.demand.toFixed(row.unit === 'MPa' ? 2 : 0)} {row.unit === 'kNm' ? 'kN·m' : row.unit}</td>
              <td>{row.capacity.toFixed(row.unit === 'MPa' ? 2 : 0)}</td>
              <td><span class="wb-r {status(row.ratio)}">{Number.isFinite(row.ratio) ? row.ratio.toFixed(2) : '∞'}</span></td>
              <td>{row.s.toFixed(1)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {:else if line}
      <div class="wb-charts">
        <BridgeChart title={t('bridge.wb.lineMoment')} unit={line.l.kind === 'strip' ? 'kN·m/m' : 'kN·m'} xs={line.xs} series={line.m} marks={supports} testid="bridge-chart-line-m" />
        <BridgeChart title={t('bridge.wb.lineShear')} unit={line.l.kind === 'strip' ? 'kN/m' : 'kN'} xs={line.xs} series={line.v} marks={supports} testid="bridge-chart-line-v" />
      </div>
    {:else}
      <Hint text={t('bridge.results.none')} />
    {/if}
  </div>
</section>

<style>
  .wb { display: flex; flex-direction: column; height: 340px; min-height: 0; border-top: 1px solid var(--st-hair-strong); background: var(--st-surface); }
  .wb-head { display: flex; align-items: center; gap: 8px; padding: 4px 8px; font-size: 0.72rem; border-bottom: 1px solid var(--st-hair); flex-wrap: wrap; }
  .wb-head select { font-size: 0.72rem; }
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
