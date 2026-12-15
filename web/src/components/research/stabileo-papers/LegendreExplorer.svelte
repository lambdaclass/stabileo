<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import ExplorerAxes from './ExplorerAxes.svelte';
  import { fmt, path, sample, scale, ticks } from './explorer-kit';
  import { LEGENDRE_DESIGNS, LEGENDRE_HEIGHTS, LEVERAGE, RECORDS, legendreReadout, legendreStrings, type LegendreDesign, type LegendreHeight } from './legendre-explorer';
  import { paperLocale } from './types';

  let { design = $bindable('iso'), height = $bindable(8) }: { design?: LegendreDesign; height?: LegendreHeight } = $props();

  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(legendreStrings[locale]);
  const left = { left: 44, right: 290, top: 12, bottom: 262 };
  const lx = scale(0, 8.5, left.left, left.right);
  const ly = scale(0, 1, left.bottom, left.top);
  const curves = LEVERAGE.map((f) => path(sample((z) => f(z), 0, 1, 120).map(([z, v]) => [v, z] as const), lx, ly));
  const right = { left: 44, right: 290, top: 12, bottom: 262 };
  const rx = scale(0, RECORDS, right.left, right.right);
  const r = $derived(legendreReadout(height, design));
  const band = $derived((right.bottom - right.top) / height);
  const storyLabel = (i: number) => height <= 12 || i % 2 === 1 || i === height;
  const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(locale, Math.abs(v), 1)}%`;
</script>

<div class="ex">
  <div class="ex-controls">
    <div class="ex-control">
      <span class="ex-group-label" id="lg-design">{t.design}</span>
      <div class="ex-chips" role="group" aria-labelledby="lg-design">
        {#each LEGENDRE_DESIGNS as d (d)}
          <button type="button" class="ex-chip" aria-pressed={design === d} onclick={() => (design = d)}>{t.designs[d]}</button>
        {/each}
      </div>
    </div>
    <div class="ex-control">
      <span class="ex-group-label" id="lg-height">{t.height}</span>
      <div class="ex-chips" role="group" aria-labelledby="lg-height">
        {#each LEGENDRE_HEIGHTS as n (n)}
          <button type="button" class="ex-chip" aria-pressed={height === n} onclick={() => (height = n)}>{n} {t.stories}</button>
        {/each}
      </div>
    </div>
  </div>

  <div class="ex-plots">
    <figure>
      <svg class="ex-svg" viewBox="0 0 300 300" role="img" aria-label={t.leverageLabel}>
        <ExplorerAxes box={left} x={lx} y={ly} {locale} xTicks={ticks(0, 8, 2)} yTicks={ticks(0, 1, 0.25)} xLabel={t.leverageAxis} yLabel={t.heightAxis} xDigits={0} yDigits={2} />
        {#each Array.from({ length: height - 1 }, (_, i) => (i + 1) / height) as z (z)}
          <line class="ex-grid" x1={left.left} x2={left.right} y1={ly(z)} y2={ly(z)} />
        {/each}
        <path class="ex-line ex-c4" d={curves[0]} />
        <path class="ex-line ex-c2" d={curves[1]} />
        <path class="ex-line ex-c1" d={curves[2]} />
        <text class="ex-strong" x={lx(1) + 4} y={ly(1) + 14}>1×</text>
        <text class="ex-strong" x={lx(4)} y={ly(1) - 2} text-anchor="middle">4×</text>
        <text class="ex-strong" x={lx(8)} y={ly(1) - 2} text-anchor="middle">8×</text>
      </svg>
      <ul class="ex-legend">
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c4" d="M2 6H26" /></svg>{t.modes[0]}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c2" d="M2 6H26" /></svg>{t.modes[1]}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c1" d="M2 6H26" /></svg>{t.modes[2]}</li>
      </ul>
    </figure>
    <figure>
      <svg class="ex-svg" viewBox="0 0 300 300" role="img" aria-label="{t.collapseLabel}: {t.designs[design]}, {height} {t.stories}">
        <g aria-hidden="true">
          {#each ticks(0, 150, 50) as v (v)}
            <line class="ex-grid" x1={rx(v)} x2={rx(v)} y1={right.top} y2={right.bottom} />
            <text x={rx(v)} y={right.bottom + 15} text-anchor="middle">{v}</text>
          {/each}
          <path class="ex-axis" d="M{right.left} {right.top}V{right.bottom}H{right.right}" />
          <text x={(right.left + right.right) / 2} y={right.bottom + 32} text-anchor="middle">{t.collapseAxis}</text>
          <text x={right.left - 30} y={(right.top + right.bottom) / 2} text-anchor="middle" transform="rotate(-90 {right.left - 30} {(right.top + right.bottom) / 2})">{t.storyAxis}</text>
        </g>
        {#each r.storyHist as count, i (i)}
          {@const top = right.bottom - (i + 1) * band}
          {#if storyLabel(i + 1)}<text x={right.left - 6} y={top + band / 2 + 4} text-anchor="end">{i + 1}</text>{/if}
          <rect class="ex-fill {i === height - 1 ? 'ex-c1' : 'ex-c2'}" x={right.left} y={top + band * 0.15} width={rx(count) - right.left} height={band * 0.7} />
          {#if count > 0}<text class="ex-strong" x={rx(count) + 4} y={top + band / 2 + 4}>{count}</text>{/if}
        {/each}
      </svg>
    </figure>
  </div>

  <dl class="ex-readout" aria-live="polite">
    <div><dt>{t.top}</dt><dd>{r.top}/{RECORDS}</dd></div>
    <div><dt>{t.upperShare}</dt><dd>{fmt(locale, r.upperShare, 1)}%</dd></div>
    <div><dt>{t.steel}</dt><dd>{design === 'elf' ? `${fmt(locale, r.steel, 2)} t` : signed(r.steel)}</dd></div>
    <div><dt>{t.intensity}</dt><dd>{design === 'elf' ? t.baseline : signed(r.intensity)}</dd></div>
  </dl>
  <p class="ex-note">{height === 4 && design !== 'elf' ? `${t.same} ` : ''}{t.note}</p>
</div>
