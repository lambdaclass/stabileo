<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import ExplorerAxes from './ExplorerAxes.svelte';
  import { fmt, path, scale, ticks, type Point } from './explorer-kit';
  import { PLAY_CHECKS, POUNDING_MODELS, POUNDING_RECORDS, POUNDING_STATS, poundingReadout, poundingStrings, poundingTrace, type PoundingCase, type PoundingModel } from './pounding-explorer';
  import { CHRISTCHURCH } from './pounding-trace';
  import { paperLocale } from './types';

  let { which = $bindable('yielding'), model = $bindable('epp'), frame = $bindable(150) }: { which?: PoundingCase; model?: PoundingModel; frame?: number } = $props();

  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(poundingStrings[locale]);
  const last = CHRISTCHURCH.elastic.length - 1;
  const trace = $derived(poundingTrace(model, which));
  const r = $derived(poundingReadout(model, which));
  const at = (series: readonly number[], f: number) => {
    const i = Math.min(last - 1, Math.floor(f));
    return series[i] + (series[i + 1] - series[i]) * (f - i);
  };
  const uA = $derived(at(trace.first, frame));
  const uB = $derived(at(trace.second, frame));
  const time = $derived(CHRISTCHURCH.start + frame * CHRISTCHURCH.step);

  const sway = 34;
  const tower = (base: number, u: number) => `M${base - 22} 220L${base - 22 + u * sway} 70L${base + 22 + u * sway} 70L${base + 22} 220`;

  const box = { left: 56, right: 548, top: 12, bottom: 222 };
  const T = [CHRISTCHURCH.start, CHRISTCHURCH.start + last * CHRISTCHURCH.step] as const;
  const x = scale(T[0], T[1], box.left, box.right);
  const y = scale(-2.4, 2.4, box.bottom, box.top);
  const gap = $derived(path(trace.first.map((u, i) => [T[0] + i * CHRISTCHURCH.step, u - trace.second[i]] as Point), x, y));

  const bars = { left: 44, right: 290, top: 12, bottom: 222 };
  const by = scale(0, 100, bars.bottom, bars.top);
  const slot = (bars.right - bars.left) / POUNDING_MODELS.length;

  let playing = $state(false);
  let raf = 0;
  let previous = 0;

  function tick(now: number) {
    if (!playing) return;
    const next = frame + (previous ? (now - previous) / 1000 / CHRISTCHURCH.step : 0);
    previous = now;
    frame = next >= last ? 0 : next;
    raf = requestAnimationFrame(tick);
  }

  function toggle() {
    playing = !playing;
    cancelAnimationFrame(raf);
    previous = 0;
    if (playing) raf = requestAnimationFrame(tick);
  }

  $effect(() => () => cancelAnimationFrame(raf));
</script>

<div class="ex">
  <div class="ex-controls">
    <div class="ex-control">
      <span class="ex-group-label" id="pd-case">{t.building}</span>
      <div class="ex-chips" role="group" aria-labelledby="pd-case">
        {#each ['twin', 'yielding'] as const as c (c)}
          <button type="button" class="ex-chip" aria-pressed={which === c} onclick={() => (which = c)}>{t.cases[c]}</button>
        {/each}
      </div>
    </div>
    <div class="ex-control">
      <span class="ex-group-label" id="pd-model">{t.model}</span>
      <div class="ex-chips" role="group" aria-labelledby="pd-model">
        {#each POUNDING_MODELS as m (m)}
          <button type="button" class="ex-chip" aria-pressed={model === m} onclick={() => (model = m)}>{t.models[m]}</button>
        {/each}
      </div>
    </div>
    <div class="ex-control">
      <label for="pd-time">{t.time}<output for="pd-time">{fmt(locale, time, 2)} s</output></label>
      <input id="pd-time" type="range" min="0" max={last} step="1" bind:value={frame} />
      <div class="ex-chips"><button type="button" class="ex-chip" aria-pressed={playing} onclick={toggle}>{playing ? t.pause : t.play}</button></div>
    </div>
  </div>

  <p class="ex-badge {which === 'twin' ? 'ex-c3' : 'ex-c1'}" aria-live="polite">{which === 'twin' ? t.lockstep : t.breaks}</p>

  <div class="ex-plots">
    <figure>
      <svg class="ex-svg" viewBox="0 0 300 250" role="img" aria-label={t.sketchLabel}>
        <line class="ex-axis" x1="20" x2="280" y1="220" y2="220" />
        <path class="ex-line ex-c2" d={tower(95, uA)} />
        <path class="ex-line {which === 'twin' ? 'ex-c2' : 'ex-c1'}" d={tower(205, uB)} />
        <line class="ex-axis ex-dot" x1={117 + uA * sway} x2={183 + uB * sway} y1="70" y2="70" />
        <text class="ex-strong" x="95" y="242" text-anchor="middle">{t.buildingA}</text>
        <text class="ex-strong" x="205" y="242" text-anchor="middle">{t.buildingB}, {t.cases[which]}</text>
        <text x="150" y="60" text-anchor="middle">{fmt(locale, uA - uB, 2)}</text>
      </svg>
    </figure>
    <figure>
      <svg class="ex-svg" viewBox="0 0 300 260" role="img" aria-label={t.barsLabel}>
        <g aria-hidden="true">
          {#each ticks(0, 100, 25) as v (v)}
            <line class="ex-grid" x1={bars.left} x2={bars.right} y1={by(v)} y2={by(v)} />
            <text x={bars.left - 6} y={by(v) + 4} text-anchor="end">{v}</text>
          {/each}
          <path class="ex-axis" d="M{bars.left} {bars.top}V{bars.bottom}H{bars.right}" />
          <text x={bars.left - 30} y={(bars.top + bars.bottom) / 2} text-anchor="middle" transform="rotate(-90 {bars.left - 30} {(bars.top + bars.bottom) / 2})">{t.barsAxis}</text>
        </g>
        {#each POUNDING_MODELS as m, i (m)}
          {@const share = which === 'twin' ? 0 : (POUNDING_STATS[m].exceed / POUNDING_RECORDS) * 100}
          <rect class="ex-fill {m === model ? 'ex-c1' : 'ex-c4'}" x={bars.left + i * slot + slot * 0.2} y={by(share)} width={slot * 0.6} height={bars.bottom - by(share)} />
          <text class="ex-strong" x={bars.left + (i + 0.5) * slot} y={by(share) - 5} text-anchor="middle">{fmt(locale, share, 1)}%</text>
          <text x={bars.left + (i + 0.5) * slot} y={bars.bottom + 15} text-anchor="middle">{t.short[m]}</text>
        {/each}
      </svg>
    </figure>
  </div>

  <div class="ex-plots"><figure>
    <svg class="ex-svg" viewBox="0 0 560 262" role="img" aria-label={t.historyLabel}>
      <ExplorerAxes {box} {x} {y} {locale} xTicks={ticks(2, 20, 2)} yTicks={ticks(-2, 2, 1)} xLabel={t.timeAxis} yLabel={t.gapAxis} xDigits={0} yDigits={0} />
      <rect class="ex-c3 ex-soft" x={box.left} y={y(trace.srss)} width={box.right - box.left} height={y(-trace.srss) - y(trace.srss)} />
      <path class="ex-line ex-c1" d={gap} />
      <line class="ex-axis" x1={x(time)} x2={x(time)} y1={box.top} y2={box.bottom} />
      <circle class="ex-c1 ex-fill" cx={x(time)} cy={y(uA - uB)} r="5" />
    </svg>
    <figcaption>{t.traced} ({t.models[trace.traced]}). {t.srssBand}: ±{fmt(locale, trace.srss, 2)}{#if which === 'yielding'}; {t.peak}: {fmt(locale, trace.peak, 2)}{/if}.</figcaption>
  </figure></div>

  <dl class="ex-readout" aria-live="polite">
    <div><dt>{t.exceed}</dt><dd>{r.exceed}/{POUNDING_RECORDS} · {fmt(locale, r.share, 1)}%</dd></div>
    <div><dt>{t.median}</dt><dd>{which === 'twin' ? '0' : fmt(locale, r.median, 3)}</dd></div>
    <div><dt>{t.overDdc}</dt><dd>{r.overDdc}/{POUNDING_RECORDS}</dd></div>
    <div><dt>{t.play2}</dt><dd>{PLAY_CHECKS.violations} / {fmt(locale, PLAY_CHECKS.study1, 0)} + {fmt(locale, PLAY_CHECKS.study2, 0)}</dd></div>
  </dl>
  <p class="ex-note">{t.note}</p>
</div>
