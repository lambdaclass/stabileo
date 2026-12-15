<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import ExplorerAxes from './ExplorerAxes.svelte';
  import { clamp, fmt, path, sample, scale, ticks } from './explorer-kit';
  import { midpointTone, separationReadout, separationStrings, worstSeparation } from './seismic-separation-explorer';
  import { paperLocale } from './types';

  let {
    periodRatio = $bindable(1.1),
    damping = $bindable(0.05),
    rho = $bindable(1),
  }: { periodRatio?: number; damping?: number; rho?: number } = $props();

  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(separationStrings[locale]);
  const box = { left: 56, right: 548, top: 12, bottom: 262 };
  const D = 4;
  const x = scale(0, D, box.left, box.right);
  const y = scale(0, 2.1, box.bottom, box.top);
  const v = $derived(separationReadout(periodRatio, damping, rho));
  const worst = $derived(path(sample((d) => worstSeparation(d, rho), 0, D, 160), x, y));
  const tone = path(sample(midpointTone, 0, D, 120), x, y);
  const equal = $derived(rho >= 0.999);
  const at = $derived(clamp(v.delta, 0, D));
  const pct = (r: number) => `${fmt(locale, r * 100, 1)}%`;
</script>

<div class="ex">
  <div class="ex-controls">
    <div class="ex-control">
      <label for="ss-ratio">{t.periodRatio}<output for="ss-ratio">{fmt(locale, periodRatio, 2)}</output></label>
      <input id="ss-ratio" type="range" min="1" max="2" step="0.01" bind:value={periodRatio} />
    </div>
    <div class="ex-control">
      <label for="ss-damping">{t.damping}<output for="ss-damping">{fmt(locale, damping * 100, 1)}%</output></label>
      <input id="ss-damping" type="range" min="0.02" max="0.1" step="0.005" bind:value={damping} />
    </div>
    <div class="ex-control">
      <label for="ss-rho">{t.rho}<output for="ss-rho">{fmt(locale, rho, 2)}</output></label>
      <input id="ss-rho" type="range" min="0.2" max="1" step="0.01" bind:value={rho} />
    </div>
  </div>

  <p class="ex-badge {v.exceeds ? 'ex-c1' : 'ex-c3'}" aria-live="polite">{v.exceeds ? t.above : t.below}</p>

  <div class="ex-plots">
    <figure>
      <svg class="ex-svg" viewBox="0 0 560 300" role="img" aria-label={t.label}>
        <ExplorerAxes {box} {x} {y} {locale} xTicks={ticks(0, D, 0.5)} yTicks={ticks(0, 2, 0.5)} xLabel={t.xAxis} yLabel={t.yAxis} />
        <line class="ex-line ex-c4 ex-dash" x1={box.left} x2={box.right} y1={y(v.abs)} y2={y(v.abs)} />
        <line class="ex-line ex-c2 ex-dash" x1={box.left} x2={box.right} y1={y(v.srss)} y2={y(v.srss)} />
        <line class="ex-line ex-c3 ex-dot" x1={box.left} x2={box.right} y1={y(0.7 * v.srss)} y2={y(0.7 * v.srss)} />
        {#if equal}<path class="ex-line ex-c4 ex-dot" d={tone} />{/if}
        <path class="ex-line ex-c1" d={worst} />
        {#if v.crossing <= D}
          <circle class="ex-solid" cx={x(v.crossing)} cy={y(v.srss)} r="4.5" />
          <text class="ex-strong" x={x(v.crossing) + 6} y={y(v.srss) + 16}>{t.crossing} δ = {fmt(locale, v.crossing, 2)}</text>
        {/if}
        <line class="ex-axis" x1={x(at)} x2={x(at)} y1={box.top} y2={box.bottom} />
        <circle class="ex-c1 ex-fill" cx={x(at)} cy={y(worstSeparation(at, rho))} r="5.5" />
      </svg>
      <ul class="ex-legend">
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c1" d="M2 6H26" /></svg>{t.worst}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c2 ex-dash" d="M2 6H26" /></svg>{t.srss}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c4 ex-dash" d="M2 6H26" /></svg>{t.abs}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c3 ex-dot" d="M2 6H26" /></svg>{t.ec8}</li>
        {#if equal}<li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c4 ex-dot" d="M2 6H26" /></svg>{t.tone}</li>{/if}
      </ul>
    </figure>
  </div>

  <dl class="ex-readout" aria-live="polite">
    <div><dt>{t.delta}</dt><dd>{fmt(locale, v.delta, 2)}</dd></div>
    <div><dt>{t.worstValue}</dt><dd>{fmt(locale, v.worst, 3)}</dd></div>
    <div><dt>{t.overSrss}</dt><dd>{pct(v.overSrss)}</dd></div>
    <div><dt>{t.overAbs}</dt><dd>{pct(v.overAbs)}</dd></div>
  </dl>
  <p class="ex-note">{#if equal}{t.equal}{' '}{/if}{t.note}</p>
</div>
