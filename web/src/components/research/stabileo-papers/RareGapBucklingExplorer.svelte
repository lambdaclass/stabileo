<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { paperLocale } from './types';
  import { GUMBEL_MEDIAN, PAD, REGIMES, argmax, effectiveLengths, gumbelShift, naiveGumbel, numberLocale, rareGapCopy, sampleGaps, shiftedGumbel, type Regime } from './rare-gap-buckling-explorer';

  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(rareGapCopy[locale]);
  const fmt2 = $derived(new Intl.NumberFormat(numberLocale(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const fmt3 = $derived(new Intl.NumberFormat(numberLocale(locale), { minimumFractionDigits: 3, maximumFractionDigits: 3, signDisplay: 'always' }));

  let n = $state(24);
  let spread = $state(1);
  let seed = $state(1);
  const REGIME_KEYS: readonly Regime[] = ['soft', 'strong'];
  let regime = $state<Regime>('soft');

  const gaps = $derived(sampleGaps(seed, n));
  const lengths = $derived(effectiveLengths(gaps, spread));
  const site = $derived(argmax(lengths));
  const longest = $derived(argmax(gaps));

  const BW = 720;
  const BX = 10;
  const BY = 78;
  const total = $derived(gaps.reduce((sum, g) => sum + g, 0) + (gaps.length + 1) * PAD);
  const scale = $derived(BW / total);
  const starts = $derived.by(() => {
    const out: number[] = [];
    let at = PAD;
    for (const g of gaps) {
      out.push(at);
      at += g + PAD;
    }
    return out;
  });
  const sx = (u: number) => BX + u * scale;
  const pads = $derived([0, ...starts.map((s, i) => s + gaps[i])]);
  const bump = $derived.by(() => {
    const a = sx(starts[site]);
    const b = sx(starts[site] + gaps[site]);
    const pts: string[] = [];
    for (let k = 0; k <= 24; k++) {
      const u = k / 24;
      pts.push(`${(a + (b - a) * u).toFixed(1)},${(BY - 30 * Math.sin(Math.PI * u)).toFixed(1)}`);
    }
    return pts.join(' ');
  });

  const GX0 = 50;
  const GX1 = 610;
  const GY0 = 20;
  const GY1 = 210;
  const gx = (x: number) => GX0 + ((x + 2) / 8) * (GX1 - GX0);
  const gy = (p: number) => GY1 - p * (GY1 - GY0);
  const curve = (f: (x: number) => number) =>
    Array.from({ length: 161 }, (_, k) => {
      const x = -2 + (8 * k) / 160;
      return `${gx(x).toFixed(1)},${gy(f(x)).toFixed(1)}`;
    }).join(' ');
  const mc = $derived(REGIMES[regime].mc);
  const shift = $derived(gumbelShift(mc));
  const naivePath = curve(naiveGumbel);
  const shiftedPath = $derived(curve((x) => shiftedGumbel(x, mc)));

  const verdict = $derived(site === longest ? t.same(site + 1) : t.different(site + 1, longest + 1));
</script>

<div class="xp">
  <h3>{t.title}</h3>
  <p class="xp-lead">{t.lead}</p>

  <div class="xp-controls">
    <div class="xp-range">
      <label for="rg-n">{t.gaps}</label>
      <input id="rg-n" type="range" min="10" max="60" step="1" value={n} oninput={(event) => (n = Number(event.currentTarget.value))} />
      <output for="rg-n">{n}</output>
    </div>
    <div class="xp-range">
      <label for="rg-spread">{t.spread}</label>
      <input id="rg-spread" type="range" min="0" max="2" step="0.05" value={spread} oninput={(event) => (spread = Number(event.currentTarget.value))} />
      <output for="rg-spread">{fmt2.format(spread)}×</output>
    </div>
    <button type="button" class="btn btn-ghost btn-sm" onclick={() => (seed += 1)}>{t.resample}</button>
  </div>

  <svg class="xp-chart" viewBox="0 0 740 120" role="img" aria-label={t.beam}>
    <title>{t.beam}</title>
    {#if site !== longest}
      <line class="longest" x1={sx(starts[longest])} x2={sx(starts[longest] + gaps[longest])} y1="104" y2="104" />
      <text class="tick" x={sx(starts[longest] + gaps[longest] / 2)} y="117" text-anchor="middle">{t.longest}</text>
    {/if}
    <line class="beam" x1={BX} x2={BX + BW} y1={BY} y2={BY} />
    {#each pads as p, i (i)}
      <rect class="pad" x={sx(p)} y={BY + 2} width={Math.max(PAD * scale, 1.5)} height="10" />
    {/each}
    <rect class="site-band" x={sx(starts[site])} y={BY - 34} width={gaps[site] * scale} height="34" />
    <polyline class="mode" points={bump} />
    <text class="label" x={sx(starts[site] + gaps[site] / 2)} y={BY - 40} text-anchor="middle">{t.site}{site === longest ? ` = ${t.longest}` : ''}</text>
  </svg>

  <p class="xp-verdict" role="status" aria-live="polite">{verdict}</p>

  <h4>{t.gumbelTitle}</h4>
  <div class="xp-controls" role="group" aria-label={t.regime}>
    {#each REGIME_KEYS as r (r)}
      <button type="button" class="btn btn-ghost btn-sm" aria-pressed={regime === r} onclick={() => (regime = r)}>{t.regimes[r]}</button>
    {/each}
  </div>
  <svg class="xp-chart" viewBox="0 0 640 250" role="img" aria-label={t.gumbelChart}>
    <title>{t.gumbelChart}</title>
    <line class="axis" x1={GX0} x2={GX1} y1={GY1} y2={GY1} />
    <line class="axis" x1={GX0} x2={GX0} y1={GY0} y2={GY1} />
    {#each [-2, 0, 2, 4, 6] as v (v)}
      <text class="tick" x={gx(v)} y={GY1 + 16} text-anchor="middle">{v}</text>
    {/each}
    {#each [0, 0.5, 1] as p (p)}
      <text class="tick" x={GX0 - 8} y={gy(p) + 4} text-anchor="end">{fmt2.format(p)}</text>
    {/each}
    <text class="tick" x={(GX0 + GX1) / 2} y={GY1 + 34} text-anchor="middle">{t.axisX}</text>
    <polyline class="naive" points={naivePath} />
    <polyline class="shifted" points={shiftedPath} />
    <line class="arrow" x1={gx(GUMBEL_MEDIAN)} x2={gx(GUMBEL_MEDIAN + shift) - 4} y1={gy(0.5)} y2={gy(0.5)} />
    <polygon class="arrowhead" points="{gx(GUMBEL_MEDIAN + shift)},{gy(0.5)} {gx(GUMBEL_MEDIAN + shift) - 8},{gy(0.5) - 4} {gx(GUMBEL_MEDIAN + shift) - 8},{gy(0.5) + 4}" />
    <text class="label" x={gx(GUMBEL_MEDIAN) - 8} y={gy(0.5) - 6} text-anchor="end">2 log M<tspan dy="3" font-size="9">C</tspan><tspan dy="-3"> = {fmt3.format(shift)}</tspan></text>
    <line class="naive" x1="420" x2="446" y1="150" y2="150" />
    <text class="tick" x="452" y="154">{t.naive}</text>
    <line class="shifted" x1="420" x2="446" y1="170" y2="170" />
    <text class="tick" x="452" y="174">{t.shifted}</text>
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
    margin: 1.5rem 0 0.5rem;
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
    gap: 0.5rem 1.25rem;
    margin-bottom: 0.5rem;
  }
  .xp-controls :global(.btn) {
    min-height: 44px;
  }
  .xp-controls :global(.btn[aria-pressed='true']) {
    border-color: var(--lp-accent);
    color: var(--accent-text);
  }
  .xp-range {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 44px;
    font-size: 0.9rem;
  }
  .xp-range label {
    font-weight: 600;
  }
  .xp-range input {
    accent-color: var(--lp-accent);
    min-height: 44px;
  }
  .xp-range output {
    font-family: var(--lp-mono);
    min-width: 3.5rem;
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
  .beam {
    stroke: var(--fg);
    stroke-width: 2;
  }
  .pad {
    fill: var(--fg-2);
  }
  .site-band {
    fill: var(--lp-accent-dim);
  }
  .mode {
    fill: none;
    stroke: var(--lp-accent);
    stroke-width: 2.5;
  }
  .longest {
    stroke: var(--fg-2);
    stroke-width: 2;
    stroke-dasharray: 5 3;
  }
  .axis {
    stroke: var(--fg-2);
  }
  .naive {
    fill: none;
    stroke: var(--fg-2);
    stroke-width: 2;
    stroke-dasharray: 6 4;
  }
  .shifted {
    fill: none;
    stroke: var(--lp-accent);
    stroke-width: 2.5;
  }
  .arrow {
    stroke: var(--fg);
    stroke-width: 1.5;
  }
  .arrowhead {
    fill: var(--fg);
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
