<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { paperLocale } from './types';
  import { TRUSS_BENCHMARKS, TRUSS_DEFAULT, TRUSS_SERIES, kirschGap, numberLocale, overCertified, ratio, trussCopy, type TrussSeries } from './truss-buckling-explorer';

  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(trussCopy[locale]);
  const pct = $derived(new Intl.NumberFormat(numberLocale(locale), { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' }));
  const pct2 = $derived(new Intl.NumberFormat(numberLocale(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' }));
  const weight = $derived(new Intl.NumberFormat(numberLocale(locale), { minimumFractionDigits: 2, maximumFractionDigits: 3 }));

  let selected = $state(TRUSS_DEFAULT);
  const bench = $derived(TRUSS_BENCHMARKS.find((b) => b.id === selected) ?? TRUSS_BENCHMARKS[0]);
  const naiveOver = $derived(overCertified(bench, 'naive'));

  const X0 = 214;
  const X1 = 470;
  const MAX = 2.25;
  const ROW = 34;
  const TOP = 26;
  const x = (r: number) => X0 + (Math.min(r, MAX) / MAX) * (X1 - X0);
  const H = TOP + TRUSS_SERIES.length * ROW + 10;
  const tone: Record<TrussSeries, string> = { michell: 'muted', certLb: 'blue', exactUb: 'ok', naive: 'accent', nlp: 'accent-soft' };

  const verdict = $derived(bench.elastic ? t.elasticNote : Math.abs(naiveOver) < 0.05 ? t.naiveMatches : t.naiveHeavier(`${pct.format(naiveOver)}%`));
</script>

<div class="xp">
  <h3>{t.title}</h3>
  <p class="xp-lead">{t.lead}</p>

  <div class="xp-controls">
    <label for="truss-bench">{t.benchmark}</label>
    <select id="truss-bench" value={selected} onchange={(event) => (selected = event.currentTarget.value)}>
      {#each TRUSS_BENCHMARKS as b (b.id)}
        <option value={b.id}>{t.kinds[b.kind]} · {t.bars(b.bars)}</option>
      {/each}
    </select>
  </div>

  <svg class="xp-chart" viewBox="0 0 640 {H}" role="img" aria-label={t.chart}>
    <title>{t.chart}</title>
    <line class="grid" x1={x(1)} x2={x(1)} y1={TOP - 14} y2={H - 6} />
    <text class="tick" x={x(1)} y={TOP - 16} text-anchor="middle">{t.reference} = 1</text>
    {#each TRUSS_SERIES as s, i (s)}
      {@const y = TOP + i * ROW}
      {@const r = ratio(bench, s)}
      <text class="label" x={X0 - 10} y={y + 15} text-anchor="end">{t.series[s]}</text>
      <rect class="bar {tone[s]}" x={X0} y={y + 2} width={x(r) - X0} height="20" rx="2" />
      <text class="value" x={Math.max(x(r), x(1)) + 6} y={y + 16}>{weight.format(bench[s])} · {pct.format(overCertified(bench, s))}%</text>
    {/each}
  </svg>

  <p class="xp-verdict" role="status" aria-live="polite">{verdict}</p>

  <h4>{t.kirschTitle}</h4>
  <p class="xp-lead">{t.kirschLead}</p>
  <svg class="xp-chart" viewBox="0 0 640 170" role="img" aria-label={t.kirschChart}>
    <title>{t.kirschChart}</title>
    <line class="axis" x1="70" x2="610" y1="140" y2="140" />
    <line class="axis" x1="80" x2="80" y1="20" y2="146" />
    <text class="tick" x="610" y="160" text-anchor="end">{t.axis} →</text>
    <text class="tick" x="80" y="160" text-anchor="middle">0</text>
    <line class="whisker" x1="80" x2="80" y1="40" y2="120" />
    <circle class="opt" cx="80" cy="80" r="6" />
    <text class="value" x="94" y="34">{t.whisker}</text>
    <path class="region" d="M300 46 C 360 28, 520 34, 590 58 L 590 124 C 520 132, 380 136, 300 120 C 270 108, 270 60, 300 46 Z" />
    <circle class="interior" cx="312" cy="84" r="5" />
    <text class="value" x="330" y="88">{t.interior}</text>
    <text class="tick" x="330" y="106">{pct2.format(kirschGap())}%</text>
    <line class="gap" x1="88" x2="304" y1="84" y2="84" />
    <text class="tick" x="196" y="76" text-anchor="middle">{t.distance}</text>
  </svg>

  <p class="xp-caveat">{t.caveat}</p>
</div>

<style>
  .xp {
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    padding: 1rem 1.1rem;
    color: var(--fg);
  }
  h3 {
    font-family: var(--lp-display);
    font-size: 1.45rem;
    color: var(--fg);
    margin: 0 0 0.5rem;
  }
  h4 {
    font-size: 1.05rem;
    margin: 1.5rem 0 0.25rem;
    color: var(--fg);
  }
  .xp-lead {
    margin: 0 0 0.75rem;
    color: var(--fg-2);
    font-size: 0.95rem;
    line-height: 1.5;
  }
  .xp-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.75rem;
    margin-bottom: 0.5rem;
  }
  .xp-controls label {
    font-weight: 600;
    font-size: 0.9rem;
  }
  select {
    min-height: 44px;
    max-width: 100%;
    padding: 0 0.6rem;
    border: 1px solid var(--card-hair);
    border-radius: 4px;
    background: var(--card);
    color: var(--fg);
    font: inherit;
  }
  .xp-chart {
    display: block;
    width: 100%;
    height: auto;
  }
  .xp-chart text {
    font-family: var(--lp-mono);
    font-size: 11px;
    fill: var(--fg);
  }
  .xp-chart .tick {
    fill: var(--fg-2);
  }
  .grid,
  .gap {
    stroke: var(--fg-2);
    stroke-dasharray: 4 3;
  }
  .axis {
    stroke: var(--fg-2);
  }
  .bar {
    transition: width 0.25s ease;
  }
  .bar.muted {
    fill: var(--fg-2);
  }
  .bar.blue {
    fill: var(--lp-blue);
  }
  .bar.ok {
    fill: var(--ok);
  }
  .bar.accent {
    fill: var(--lp-accent);
  }
  .bar.accent-soft {
    fill: var(--lp-accent-dim);
    stroke: var(--lp-accent);
  }
  .whisker {
    stroke: var(--lp-accent);
    stroke-width: 4;
  }
  .opt {
    fill: var(--lp-accent);
  }
  .region {
    fill: var(--lp-accent-dim);
    stroke: var(--fg-2);
  }
  .interior {
    fill: var(--fg-2);
  }
  .xp-verdict {
    margin: 0.5rem 0 0;
    font-weight: 600;
    color: var(--accent-text);
  }
  .xp-caveat {
    margin: 0.75rem 0 0;
    font-size: 0.85rem;
    color: var(--fg-2);
  }
</style>
