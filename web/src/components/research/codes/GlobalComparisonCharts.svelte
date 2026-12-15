<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import ExplorerAxes from '../stabileo-papers/ExplorerAxes.svelte';
  import { fmt, path, scale, ticks } from '../stabileo-papers/explorer-kit';
  import { RELIABILITY_THEOREMS, SEISMIC_TABLE, SHARES, SHEAR_TABLE, rank, rankedRows, type ChartTab, type ReliabilityRow, type Share } from './charts';
  import { leanUrl } from './data';
  import { HUB_STRINGS } from './hub-copy';
  import { auditLocale } from './i18n';

  let { share = $bindable<Share>(0.5), tab = $bindable<ChartTab>('shear') }: { share?: Share; tab?: ChartTab } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const h = $derived(HUB_STRINGS[locale]);
  const r = $derived(h.charts.reliability);
  const rows = $derived(rankedRows(share));
  const BETA_MAX = 5;

  const status = (row: ReliabilityRow) => (row.status === 'checked' && (row.id === 'eg' || row.id === 'en610') ? r.checkedFor[row.id] : r.statuses[row.status]);

  let width = $state(640);
  const W = $derived(Math.max(300, width - 1));
  const H = 300;
  const box = $derived({ left: 52, right: W - 16, top: 18, bottom: H - 46 });

  type Line = { key: string; tone: string; points: [number, number][]; loose?: [number, number][] };
  const chart = $derived.by(() => {
    if (tab === 'shear') {
      const x = scale(0, 3000, box.left, box.right);
      const y = scale(0, 0.7, box.bottom, box.top);
      const pick = (values: readonly number[], rho: number): [number, number][] => SHEAR_TABLE.d.flatMap((d, i) => (SHEAR_TABLE.rho[i] === rho ? [[d, values[i]] as [number, number]] : []));
      const series = (key: string, tone: string, values: readonly number[]): Line => ({ key, tone, points: pick(values, 0.2), loose: pick(values, 1) });
      const lines: Line[] = [
        series(h.charts.shear.series.aci14, 'gc-c2', SHEAR_TABLE.aci14),
        series(h.charts.shear.series.aci19, 'gc-c1', SHEAR_TABLE.aci19),
        series(h.charts.shear.series.en, 'gc-c3', SHEAR_TABLE.en),
      ];
      return { x, y, lines, xTicks: ticks(0, 3000, 500), yTicks: ticks(0, 0.7, 0.1), xDigits: 0, yDigits: 1, xLabel: h.charts.shear.xAxis, yLabel: h.charts.shear.yAxis, title: h.charts.shear.title };
    }
    const x = scale(0, 0.45, box.left, box.right);
    const y = scale(0, 2, box.bottom, box.top);
    const at = (values: readonly number[]): [number, number][] => SEISMIC_TABLE.T.map((T, i) => [T, values[i]]);
    const lines: Line[] = [
      { key: h.charts.seismic.series.asce, tone: 'gc-c4', points: [[0, 1], [0.45, 1]] },
      { key: h.charts.seismic.series.tbdy, tone: 'gc-c1', points: at(SEISMIC_TABLE.tbdy) },
      { key: h.charts.seismic.series.en, tone: 'gc-c3', points: at(SEISMIC_TABLE.en) },
    ];
    return { x, y, lines, xTicks: ticks(0, 0.45, 0.1), yTicks: ticks(0, 2, 0.5), xDigits: 1, yDigits: 1, xLabel: h.charts.seismic.xAxis, yLabel: h.charts.seismic.yAxis, title: h.charts.seismic.title };
  });
  const tabs: ChartTab[] = ['shear', 'seismic'];
</script>

<div class="gc">
  <section class="gc-block" aria-labelledby="gc-reliability" data-share={share}>
    <h3 id="gc-reliability">{r.title}</h3>
    <div class="gc-pills" role="group" aria-label={r.share}>
      <span class="gc-pill-label">{r.share}</span>
      {#each SHARES as option (option)}
        <button type="button" class="gc-pill" aria-pressed={share === option} data-share-button={option} onclick={() => (share = option)}>{fmt(locale, option, 1)}</button>
      {/each}
    </div>
    <ol class="gc-bars" aria-label={r.axis}>
      {#each rows as { row, beta }, i (row.id)}
        {@const place = rank(rows, i)}
        <li class="gc-row gc-{row.status}" data-row={row.id} data-beta={beta} data-rank={place.rank} data-tied={place.tied}>
          <span class="gc-rank">{place.tied ? '=' : ''}{place.rank}</span>
          <span class="gc-name">
            <strong>{r.countries[row.id]}</strong>
            <span class="gc-format" lang="en">{row.label}</span>
          </span>
          <span class="gc-track" aria-hidden="true"><span class="gc-bar" style:width="{(beta / BETA_MAX) * 100}%"></span></span>
          <span class="gc-beta">β {fmt(locale, beta, 2)}</span>
          <span class="gc-status">{status(row)}</span>
        </li>
      {/each}
    </ol>
    <p class="gc-note">{r.tie}</p>
    <p class="gc-note">{r.model}</p>
    <p class="gc-lean">
      <span>{r.lean}</span>
      {#each RELIABILITY_THEOREMS as theorem (theorem.name)}
        <a href={leanUrl(theorem)} rel="noreferrer" target="_blank" lang="en" data-kind="lean"><code>{theorem.name}</code> ↗</a>
      {/each}
    </p>
  </section>

  <section class="gc-block" aria-labelledby="gc-gap" data-tab={tab}>
    <div class="gc-pills" role="group" aria-label={h.charts.tabs}>
      {#each tabs as option (option)}
        <button type="button" class="gc-pill" aria-pressed={tab === option} data-tab-button={option} onclick={() => (tab = option)}>{h.charts[option].tab}</button>
      {/each}
    </div>
    <h3 id="gc-gap">{chart.title}</h3>
    <p class="gc-gap" data-testid="gc-gap">{h.charts[tab].gap}</p>
    <figure class="gc-figure" bind:clientWidth={width}>
      <svg class="gc-svg" viewBox="0 0 {W} {H}" width={W} height={H} role="img" aria-label={chart.title}>
        <ExplorerAxes {box} x={chart.x} y={chart.y} {locale} xTicks={chart.xTicks} yTicks={chart.yTicks} xLabel={chart.xLabel} yLabel={chart.yLabel} xDigits={chart.xDigits} yDigits={chart.yDigits} />
        {#each chart.lines as line (line.key)}
          <path class="gc-line {line.tone}" d={path(line.points, chart.x, chart.y)} />
          {#if line.tone !== 'gc-c4'}
            {#each line.points as [u, v], i (i)}
              <circle class="gc-dot {line.tone}" cx={chart.x(u)} cy={chart.y(v)} r="4" />
            {/each}
            {#each line.loose ?? [] as [u, v], i (i)}
              <circle class="gc-hollow {line.tone}" cx={chart.x(u)} cy={chart.y(v)} r="4.5" data-loose="rho" />
            {/each}
          {/if}
        {/each}
      </svg>
      <ul class="gc-legend">
        {#each chart.lines as line (line.key)}
          <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="gc-line {line.tone}" d="M2 6H26" /></svg>{line.key}</li>
        {/each}
        {#if tab === 'shear'}
          <li><svg viewBox="0 0 28 12" aria-hidden="true"><circle class="gc-hollow gc-c4" cx="14" cy="6" r="4" /></svg>{h.charts.shear.rho}</li>
        {/if}
      </ul>
    </figure>
    {#if tab === 'seismic'}
      <table class="gc-table">
        <caption>{h.charts.seismic.reduction}</caption>
        <thead>
          <tr><th scope="col">T (s)</th><th scope="col">{h.charts.seismic.codes}</th></tr>
        </thead>
        <tbody>
          {#each SEISMIC_TABLE.T as T, i (T)}
            <tr><th scope="row">{fmt(locale, T, 2)}</th><td>{SEISMIC_TABLE.reduction[i].map((v) => fmt(locale, v, 1)).join(' / ')}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <p class="gc-note">{h.charts[tab].note}</p>
  </section>
</div>

<style>
  .gc {
    display: grid;
    gap: 2.5rem;
    min-width: 0;
  }
  .gc-block {
    display: grid;
    gap: 0.8rem;
    min-width: 0;
  }
  .gc h3 {
    margin: 0;
    font-size: 1.1rem;
    color: var(--fg);
  }
  .gc-pills {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }
  .gc-pill-label {
    margin-right: 0.3rem;
    color: var(--fg-2);
    font-size: 0.88rem;
  }
  .gc-pill {
    min-height: 44px;
    min-width: 44px;
    padding: 0.4rem 0.85rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: transparent;
    color: var(--fg);
    font: 500 0.88rem/1.3 var(--lp-sans);
    text-align: start;
    cursor: pointer;
  }
  .gc-pill[aria-pressed='true'] {
    border-color: var(--lp-accent);
    color: var(--accent-text);
    font-weight: 600;
  }
  .gc-pill:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .gc-bars {
    display: grid;
    gap: 0;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .gc-row {
    display: grid;
    grid-template-columns: 2rem minmax(0, 15rem) minmax(4rem, 1fr) 4.2rem minmax(0, 8rem);
    align-items: center;
    gap: 0.25rem 0.75rem;
    padding: 0.45rem 0;
    border-bottom: 1px solid var(--card-hair);
    font-size: 0.9rem;
  }
  .gc-rank {
    color: var(--fg-2);
    font: 0.8rem var(--lp-mono);
  }
  .gc-name {
    display: grid;
    min-width: 0;
  }
  .gc-name strong {
    color: var(--fg);
    font-weight: 600;
  }
  .gc-format {
    color: var(--fg-2);
    font: 0.76rem/1.4 var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .gc-track {
    height: 10px;
    border-radius: 2px;
    background: var(--card-hair);
    overflow: hidden;
  }
  .gc-bar {
    display: block;
    height: 100%;
    background: var(--fg-2);
    transition: width 220ms ease;
  }
  .gc-implemented .gc-bar {
    background: var(--lp-accent);
  }
  .gc-checked .gc-bar {
    background: var(--ok);
  }
  .gc-beta {
    color: var(--fg);
    font: 600 0.9rem var(--lp-mono);
    font-variant-numeric: tabular-nums;
    text-align: end;
  }
  .gc-status {
    color: var(--fg-2);
    font-size: 0.8rem;
  }
  .gc-confirm .gc-status,
  .gc-loadSide .gc-status {
    color: var(--rs-warn-text);
  }
  .gc-note {
    margin: 0;
    max-width: 46rem;
    color: var(--fg-2);
    font-size: 0.88rem;
    line-height: 1.55;
  }
  .gc-lean {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 1rem;
    margin: 0;
    color: var(--fg-2);
    font-size: 0.85rem;
  }
  .gc-lean a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    max-width: 100%;
    color: var(--fg);
    overflow-wrap: anywhere;
  }
  .gc-lean code {
    font: 0.8rem var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .gc-gap {
    margin: 0;
    color: var(--accent-text);
    font: 600 1.35rem/1.2 var(--lp-display);
  }
  .gc-figure {
    margin: 0;
    min-width: 0;
  }
  .gc-svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
    font: 12px var(--lp-sans);
  }
  .gc :global(.gc-svg text) {
    fill: var(--fg-2);
  }
  .gc :global(.ex-axis) {
    stroke: var(--fg-2);
    stroke-width: 1;
    fill: none;
  }
  .gc :global(.ex-grid) {
    stroke: var(--card-hair);
    stroke-width: 1;
    fill: none;
  }
  .gc-line {
    fill: none;
    stroke-width: 2.25;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .gc-dot {
    stroke: var(--st-surface);
    stroke-width: 1.5;
  }
  .gc-c1 {
    stroke: var(--lp-accent);
  }
  .gc-dot.gc-c1 {
    fill: var(--lp-accent);
  }
  .gc-c2 {
    stroke: var(--rs-warn-text);
    stroke-dasharray: 6 4;
  }
  .gc-dot.gc-c2 {
    fill: var(--rs-warn-text);
    stroke-dasharray: none;
  }
  .gc-c3 {
    stroke: var(--ok);
  }
  .gc-dot.gc-c3 {
    fill: var(--ok);
  }
  .gc-c4 {
    stroke: var(--fg-2);
    stroke-dasharray: 2 3;
  }
  .gc-hollow {
    fill: var(--st-surface);
    stroke-width: 2;
    stroke-dasharray: none;
  }
  .gc-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin: 0.4rem 0 0;
    padding: 0;
    list-style: none;
    color: var(--fg-2);
    font-size: 0.85rem;
  }
  .gc-legend li {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .gc-legend svg {
    flex: none;
    width: 1.75rem;
    height: 0.75rem;
  }
  .gc-table {
    width: 100%;
    max-width: 28rem;
    border-collapse: collapse;
    font-size: 0.88rem;
  }
  .gc-table caption {
    margin-bottom: 0.3rem;
    color: var(--fg-2);
    text-align: start;
  }
  .gc-table th,
  .gc-table td {
    padding: 0.35rem 0.5rem 0.35rem 0;
    border-bottom: 1px solid var(--card-hair);
    color: var(--fg);
    text-align: start;
    font-variant-numeric: tabular-nums;
  }
  .gc-table td,
  .gc-table tbody th {
    font-family: var(--lp-mono);
  }
  @media (max-width: 40rem) {
    .gc-row {
      grid-template-columns: 2rem minmax(0, 1fr) 4.2rem;
    }
    .gc-beta {
      grid-row: 1;
      grid-column: 3;
    }
    .gc-track {
      grid-column: 2 / 4;
    }
    .gc-status {
      grid-column: 2 / 4;
    }
  }
</style>
