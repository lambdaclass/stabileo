<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { paperLocale } from './types';
  import { ALPHA_MAX, ALPHA_MIN, KAPPA_MAX, NUMBER_LOCALE, PLOT, POWER_LAW_COPY, PRESETS, curvePath, kappa, regime, xOf, yOf } from './power-law-damping-explorer';

  const locale = $derived(paperLocale(publicI18n.locale));
  const copy = $derived(POWER_LAW_COPY[locale]);
  const fmt = $derived(new Intl.NumberFormat(NUMBER_LOCALE[locale], { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const tick = $derived(new Intl.NumberFormat(NUMBER_LOCALE[locale], { maximumFractionDigits: 1 }));

  let alpha = $state(1);

  const k = $derived(kappa(alpha));
  const kind = $derived(regime(alpha));
  const verdict = $derived(copy.verdict[kind].replace('{k}', fmt.format(k)));
  const curve = curvePath();
  const one = yOf(1);
  const x0 = xOf(ALPHA_MIN);
  const x1 = xOf(ALPHA_MAX);
  const yTop = yOf(KAPPA_MAX);
  const yBottom = yOf(0);
  const alphaTicks = [0, 0.5, 1, 1.5, 2, 2.5, 3];
  const kappaTicks = [0, 0.5, 1, 1.5, 2];
</script>

<div class="xp">
  <h3>{copy.title}</h3>
  <p class="xp-lead">{copy.lead}</p>

  <div class="xp-controls">
    <label for="pl-alpha">{copy.slider}</label>
    <div class="xp-row">
      <input id="pl-alpha" type="range" min={ALPHA_MIN} max={ALPHA_MAX} step="0.01" value={alpha} oninput={(event) => (alpha = Number(event.currentTarget.value))} />
      <output for="pl-alpha">α = {fmt.format(alpha)}</output>
    </div>
    <div class="xp-presets" role="group" aria-label={copy.presets}>
      {#each PRESETS as preset (preset.key)}
        <button type="button" class="btn btn-ghost btn-sm" aria-pressed={Math.abs(alpha - preset.alpha) < 1e-9} onclick={() => (alpha = preset.alpha)}>{copy.preset[preset.key]}</button>
      {/each}
    </div>
  </div>

  <svg class="xp-plot" viewBox="0 0 {PLOT.w} {PLOT.h}" role="img" aria-label={copy.aria}>
    <title>{copy.aria}</title>
    <rect class="zone-safe" x={x0} y={yTop} width={x1 - x0} height={one - yTop} />
    <rect class="zone-unsafe" x={x0} y={one} width={x1 - x0} height={yBottom - one} />
    {#each kappaTicks as t (t)}
      <line class="grid" x1={x0} x2={x1} y1={yOf(t)} y2={yOf(t)} />
      <text class="tick" x={x0 - 8} y={yOf(t) + 4} text-anchor="end">{tick.format(t)}</text>
    {/each}
    {#each alphaTicks as t (t)}
      <text class="tick" x={xOf(t)} y={yBottom + 18} text-anchor="middle">{tick.format(t)}</text>
    {/each}
    <line class="axis" x1={x0} x2={x1} y1={yBottom} y2={yBottom} />
    <line class="axis" x1={x0} x2={x0} y1={yTop} y2={yBottom} />
    <line class="unity" x1={x0} x2={x1} y1={one} y2={one} />
    <text class="zone-label" x={x1 - 6} y={yTop + 16} text-anchor="end">{copy.above}</text>
    <text class="zone-label" x={x1 - 6} y={yBottom - 8} text-anchor="end">{copy.below}</text>
    <path class="curve" d={curve} fill="none" />
    <line class="guide" x1={xOf(alpha)} x2={xOf(alpha)} y1={yBottom} y2={yOf(k)} />
    <line class="guide" x1={x0} x2={xOf(alpha)} y1={yOf(k)} y2={yOf(k)} />
    <circle class="marker marker-{kind}" cx={xOf(alpha)} cy={yOf(k)} r="7" />
    <text class="axis-label" x={(x0 + x1) / 2} y={PLOT.h - 6} text-anchor="middle">{copy.axisX}</text>
    <text class="axis-label" x="14" y={(yTop + yBottom) / 2} text-anchor="middle" transform="rotate(-90 14 {(yTop + yBottom) / 2})">κ = E* / E<tspan dy="3" font-size="9">EL</tspan></text>
  </svg>

  <p class="xp-readout">
    <span>{copy.ratio}: <strong>κ = {fmt.format(k)}</strong></span>
    <span class="xp-badge badge-{kind}">{copy.regime[kind]}</span>
  </p>
  <p class="xp-status" role="status" aria-live="polite">{verdict}</p>
  <p class="xp-caveat">{copy.caveat}</p>
</div>

<style>
  .xp {
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    padding: 1rem 1.1rem;
  }
  h3 {
    font-family: var(--lp-display);
    font-size: 1.45rem;
    color: var(--fg);
    margin: 0 0 0.5rem;
  }
  .xp-lead {
    margin: 0 0 0.75rem;
    color: var(--fg-2);
    max-width: 46rem;
  }
  .xp-controls label {
    display: block;
    font-weight: 600;
    color: var(--fg);
  }
  .xp-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .xp-row input {
    flex: 1;
    min-height: 44px;
    accent-color: var(--lp-accent);
  }
  output {
    font: 600 1rem var(--lp-mono);
    color: var(--fg);
    min-width: 6.5rem;
    text-align: right;
  }
  .xp-presets {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 0.5rem 0 0.75rem;
  }
  .xp-presets :global(.btn) {
    min-height: 44px;
    white-space: normal;
  }
  .xp-presets :global(.btn[aria-pressed='true']) {
    border-color: var(--lp-accent);
    color: var(--accent-text);
  }
  .xp-plot {
    display: block;
    width: 100%;
    height: auto;
  }
  .zone-safe {
    fill: var(--ok);
    opacity: 0.1;
  }
  .zone-unsafe {
    fill: var(--lp-accent);
    opacity: 0.1;
  }
  .grid {
    stroke: var(--hair);
  }
  .axis {
    stroke: var(--fg-2);
  }
  .unity {
    stroke: var(--fg-2);
    stroke-dasharray: 6 4;
  }
  .curve {
    stroke: var(--fg);
    stroke-width: 2.5;
  }
  .guide {
    stroke: var(--fg-2);
    stroke-dasharray: 3 3;
  }
  .marker {
    stroke: var(--card);
    stroke-width: 2;
    transition: fill 0.2s;
  }
  .marker-conservative {
    fill: var(--ok);
  }
  .marker-exact {
    fill: var(--lp-blue);
  }
  .marker-unconservative {
    fill: var(--lp-accent);
  }
  .tick,
  .axis-label,
  .zone-label {
    fill: var(--fg-2);
    font: 12px var(--lp-mono);
  }
  .axis-label {
    fill: var(--fg);
  }
  .xp-readout {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    margin: 0.5rem 0 0.25rem;
    color: var(--fg);
  }
  .xp-readout strong {
    font-family: var(--lp-mono);
  }
  .xp-badge {
    border: 1px solid currentColor;
    border-radius: 3px;
    padding: 0.1rem 0.5rem;
    font-size: 0.85rem;
    font-weight: 600;
    transition: color 0.2s;
  }
  .badge-conservative {
    color: var(--ok);
  }
  .badge-exact {
    color: var(--lp-blue);
  }
  .badge-unconservative {
    color: var(--accent-text);
  }
  .xp-status {
    margin: 0.25rem 0;
    color: var(--fg);
    max-width: 46rem;
  }
  .xp-caveat {
    margin: 0.5rem 0 0;
    font-size: 0.85rem;
    color: var(--fg-2);
    max-width: 46rem;
  }
</style>
