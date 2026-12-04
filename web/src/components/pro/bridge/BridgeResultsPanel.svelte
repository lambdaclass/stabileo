<script lang="ts">
  /**
   * Step 6: the run and its verdict. One row per girder and span with its most demanding check;
   * a row opens the girder's workbench under the model. Bearings with their reactions, the
   * girder's losses and camber. Slab and box decks list their lines' envelopes.
   */
  import { t, tp } from '../../../lib/i18n';
  import Hint from '../Hint.svelte';
  import { uiStore } from '../../../lib/store';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { bridgeData } from '../../../lib/bridge/apply';
  import { LIVE_LOAD, temperatureRange } from '../../../lib/bridge/codes';
  import { bridgeReportHtml } from '../../../lib/bridge/report';
  import { downloadResultText } from '../../../lib/export/provenance-attach';

  const r = $derived(bridgeUi.results);
  const checks = $derived(bridgeUi.checks);
  /** The strand stress before transfer sits at its limit by design; it governs only past it. */
  const worstOf = (rows: { ratio: number; key: string }[]) => rows
    .filter((r) => r.key !== 'strandJack' || r.ratio > 1 + 1e-9)
    .reduce((a, b) => (b.ratio > a.ratio ? b : a), { ratio: 0, key: rows[0]?.key ?? 'strandJack' });
  const statusOf = (ratio: number) => (ratio > 1 + 1e-9 ? 'fail' : ratio > 0.9 ? 'near' : 'ok');
  const focused = $derived(checks[bridgeUi.focus] ?? null);

  const bearings = $derived.by(() => {
    if (!r) return [];
    const f = LIVE_LOAD[bridgeData()?.spec.code ?? 'cirsoc801'].factors.strengthI;
    const spec = bridgeData()?.spec;
    const tr = spec ? temperatureRange(spec.loads.climate, spec.loads.setTemp) : { rise: 0, fall: 0 };
    const dT = Math.max(tr.rise, tr.fall);
    const bySupport = new Map<number, { max: number; min: number; service: number; h: number; move: number }>();
    for (const b of r.bearings) {
      const service = b.dead + b.dw + b.ll.max;
      const max = f.dcMax * b.dead + f.dwMax * b.dw + f.ll * b.ll.max;
      const min = f.dcMin * b.dead + f.dwMin * b.dw + f.ll * b.ll.min;
      const prev = bySupport.get(b.support) ?? { max: -Infinity, min: Infinity, service: -Infinity, h: 0, move: 0 };
      const h = b.br.h + b.tu.h * dT, move = b.br.move + b.tu.move * (tr.rise + tr.fall);
      bySupport.set(b.support, { max: Math.max(prev.max, max), min: Math.min(prev.min, min), service: Math.max(prev.service, service), h: Math.max(prev.h, h), move: Math.max(prev.move, move) });
    }
    return [...bySupport.entries()].sort((a, b) => a[0] - b[0]);
  });

  const lineSummary = $derived.by(() => r?.lines.map((l, i) => {
    let mMax = 0, mMin = 0, v = 0;
    for (const s of l.stations) {
      const dead = (['DC1', 'DC2', 'DC3', 'DW'] as const).reduce((n, k) => n + (s.dead[k].m ?? 0), 0);
      mMax = Math.max(mMax, dead + (s.ll.m?.max ?? 0)); mMin = Math.min(mMin, dead + (s.ll.m?.min ?? 0));
      const vd = (['DC1', 'DC2', 'DC3', 'DW'] as const).reduce((n, k) => n + (s.dead[k].v ?? 0), 0);
      v = Math.max(v, Math.abs(vd + (s.ll.v?.max ?? 0)), Math.abs(vd + (s.ll.v?.min ?? 0)));
    }
    return { i, kind: l.kind, t: l.t, mMax, mMin, v };
  }) ?? []);

  function open(i: number) { bridgeUi.focus = i; bridgeUi.dock = true; select(); }
  function report() {
    const data = bridgeData();
    if (!data || !r) return;
    void downloadResultText(bridgeReportHtml(data.spec, r, checks, (k, p) => (p ? tp(k, p) : t(k)), t('bridge.report.title')), 'bridge-report.html', 'text/html');
  }
  function select() {
    const data = bridgeData(), c = focused;
    if (!data || !c) return;
    const line = data.map.lines[c.line];
    if (line) uiStore.selectElements(line.stations.filter((s) => c.span < 0 || s.span === c.span).map((s) => s.member));
  }
</script>

<section class="pk-card" data-testid="bridge-results">
  <h5 class="pk-heading">{t('bridge.results.title')}</h5>
  {#if bridgeUi.running}
    <div class="br-bar" role="progressbar" aria-valuenow={Math.round(bridgeUi.progress * 100)} aria-valuemin="0" aria-valuemax="100" data-testid="bridge-progress">
      <div style:width="{Math.round(bridgeUi.progress * 100)}%"></div>
    </div>
    <p class="pk-hint">{t('bridge.results.running')}</p>
  {:else if bridgeUi.error}
    <p class="pk-warn" data-testid="bridge-error">{bridgeUi.error}</p>
  {:else if !r}
    <Hint text={t('bridge.results.none')} />
  {:else}
    <p class="pk-hint" data-testid="bridge-results-meta">{tp('bridge.results.meta', { lanes: r.lanes, ms: Math.round(r.ms), lines: r.lines.length })}</p>
    <button class="pk-btn" onclick={report} data-testid="bridge-report">{t('bridge.results.report')}</button>
    {#if !bridgeUi.current}<p class="pk-warn" data-testid="bridge-stale">{t('bridge.results.stale')}</p>{/if}
  {/if}
</section>

{#if r && checks.length}
  <section class="pk-card">
    <h5 class="pk-heading">{t('bridge.results.girders')}</h5>
    <table class="br-t" data-testid="bridge-checks">
      <thead><tr><th>{t('bridge.results.girder')}</th><th>{t('bridge.results.span')}</th><th>{t('bridge.results.governs')}</th><th>η</th><th title={t('bridge.results.rfHint')}>RF</th></tr></thead>
      <tbody>
        {#each checks as c, i (i)}
          {@const w = worstOf(c.rows)}
          <tr class:on={bridgeUi.focus === i && bridgeUi.dock} onclick={() => open(i)} data-testid="bridge-check-row-{i}">
            <td>{c.kind === 'girder' ? tp('bridge.girderName', { n: c.line + 1 }) : `${t(`bridge.line.${c.kind}`)} ${c.t.toFixed(2)}`}</td><td>{c.span >= 0 ? c.span + 1 : '—'}</td><td>{t(`bridge.check.${w.key}`)}</td>
            <td><span class="br-ratio {statusOf(w.ratio)}" data-testid="bridge-ratio-{i}">{w.ratio.toFixed(2)}</span></td>
            <td><span class="br-ratio {c.rating ? (c.rating.inventory < 1 ? 'fail' : 'ok') : ''}" data-testid="bridge-rf-{i}">{c.rating ? c.rating.inventory.toFixed(2) : '—'}</span></td>
          </tr>
        {/each}
      </tbody>
    </table>
    <div class="pk-row">
      <button class="pk-btn" onclick={() => open(bridgeUi.focus)} data-testid="bridge-open-dock">{t('bridge.results.openDock')}</button>
      <button class="pk-btn" onclick={select} data-testid="bridge-select-girder">{t('bridge.results.select')}</button>
    </div>
  </section>
  {#if focused?.rating}
    <section class="pk-card" data-testid="bridge-rating">
      <h5 class="pk-heading">{t('bridge.results.ratingTitle')}</h5>
      <p class="pk-hint">{tp('bridge.results.rating', { inv: focused.rating.inventory.toFixed(2), op: focused.rating.operating.toFixed(2), by: t(`bridge.rating.${focused.rating.governs}`), s: focused.rating.s.toFixed(1) })}</p>
    </section>
  {/if}
  {#if focused?.losses && focused.camber}
    <section class="pk-card" data-testid="bridge-losses">
      <h5 class="pk-heading">{tp('bridge.results.lossesOf', { g: focused.line + 1, s: focused.span + 1 })}</h5>
      <p class="pk-hint">{tp('bridge.results.losses', { fpbt: focused.losses.fpbt.toFixed(0), es: focused.losses.es.toFixed(0), lt: focused.losses.lt.toFixed(0), fpe: focused.losses.fpe.toFixed(0), pct: ((100 * (focused.losses.es + focused.losses.lt)) / focused.losses.fpbt).toFixed(1) })}</p>
      <p class="pk-hint">{tp('bridge.results.camber', { tr: (focused.camber.transfer * 1000).toFixed(0), er: (focused.camber.erection * 1000).toFixed(0) })}</p>
    </section>
  {/if}
{:else if r}
  <section class="pk-card">
    <h5 class="pk-heading">{t('bridge.results.lines')}</h5>
    <table class="br-t" data-testid="bridge-lines">
      <thead><tr><th>{t('bridge.results.line')}</th><th>M+ (kN·m)</th><th>M− (kN·m)</th><th>V (kN)</th></tr></thead>
      <tbody>
        {#each lineSummary as l (l.i)}
          <tr onclick={() => open(l.i)}><td>{t(`bridge.line.${l.kind}`)} {l.t.toFixed(2)}</td><td>{l.mMax.toFixed(0)}</td><td>{l.mMin.toFixed(0)}</td><td>{l.v.toFixed(0)}</td></tr>
        {/each}
      </tbody>
    </table>
    <Hint text={t('bridge.results.linesHint')} />
    <button class="pk-btn" onclick={() => open(0)} data-testid="bridge-open-dock">{t('bridge.results.openDock')}</button>
  </section>
{/if}

{#if r}
  <section class="pk-card" data-testid="bridge-bearings">
    <h5 class="pk-heading">{t('bridge.results.bearings')}</h5>
    <table class="br-t">
      <thead><tr><th>{t('bridge.results.support')}</th><th>{t('bridge.results.service')}</th><th>{t('bridge.results.strengthMax')}</th><th>{t('bridge.results.strengthMin')}</th><th>{t('bridge.results.horizontal')}</th><th>{t('bridge.results.movement')}</th></tr></thead>
      <tbody>
        {#each bearings as [k, b] (k)}
          <tr><td>{k + 1}</td><td>{b.service.toFixed(0)}</td><td>{b.max.toFixed(0)}</td><td class:br-up={b.min < 0}>{b.min.toFixed(0)}</td><td data-testid="bridge-bearing-h-{k}">{b.h.toFixed(0)}</td><td>{(b.move * 1000).toFixed(1)}</td></tr>
        {/each}
      </tbody>
    </table>
    <Hint text={t('bridge.results.bearingsHint')} />
  </section>
{/if}

<style>
  .br-bar { height: 6px; background: var(--st-surface-3); border-radius: 3px; overflow: hidden; }
  .br-bar div { height: 100%; background: var(--st-accent); transition: width 0.2s; }
  .br-t { width: 100%; border-collapse: collapse; font-size: 0.68rem; margin-bottom: 4px; }
  .br-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 2px 3px; }
  .br-t td { padding: 2px 3px; border-top: 1px solid var(--st-hair); }
  .br-t tbody tr { cursor: pointer; }
  .br-t tbody tr:hover, .br-t tbody tr.on { background: var(--st-selected-bg); }
  .br-ratio { font-family: var(--st-mono); padding: 0 4px; border-radius: 3px; }
  .br-ratio.ok { color: var(--st-ok); }
  .br-ratio.near { color: var(--st-warn); }
  .br-ratio.fail { color: var(--st-danger); font-weight: 600; }
  .br-up { color: var(--st-warn); }
</style>
