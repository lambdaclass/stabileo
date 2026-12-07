<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import ExplorerAxes from './ExplorerAxes.svelte';
  import { fmt, path, sample, scale, ticks } from './explorer-kit';
  import { MU_STAR, MU_THRESHOLDS, frictionReadout, frictionStrings, minimumEnergy, monotonePush } from './friction-pendulum-explorer';
  import { paperLocale } from './types';

  let { mu = $bindable(0.2) }: { mu?: number } = $props();

  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(frictionStrings[locale]);
  const box = { left: 56, right: 548, top: 12, bottom: 262 };
  const x = scale(0, 0.56, box.left, box.right);
  const y = scale(2, 6.5, box.bottom, box.top);
  const exact = path(sample((m) => minimumEnergy(m).energy / m, 0.02, 0.55, 180), x, y);
  const push = path(sample((m) => monotonePush(m) / m, 0.18, 0.55, 80), x, y);
  const weak = y(16 / Math.PI);
  const dh = y(8 / Math.PI);
  const marks = MU_THRESHOLDS.map((m) => [m, minimumEnergy(m).energy / m] as const);
  const v = $derived(frictionReadout(mu));
</script>

<div class="ex">
  <div class="ex-controls">
    <div class="ex-control">
      <label for="fp-mu">{t.friction}<output for="fp-mu">{fmt(locale, mu, 3)}</output></label>
      <input id="fp-mu" type="range" min="0.02" max="0.55" step="0.005" bind:value={mu} />
    </div>
    <div class="ex-control">
      <span class="ex-group-label" id="fp-presets">{t.presets}</span>
      <div class="ex-chips" role="group" aria-labelledby="fp-presets">
        {#each [0.05, 0.1, 0.2, MU_STAR, 0.5] as p (p)}
          <button type="button" class="ex-chip" aria-pressed={Math.abs(mu - p) < 1e-4} onclick={() => (mu = p)}>μ = {fmt(locale, p, p === MU_STAR ? 5 : 2)}</button>
        {/each}
      </div>
    </div>
  </div>

  <p class="ex-badge {v.monotone ? 'ex-c3' : 'ex-c1'}" aria-live="polite">{v.monotone ? t.monotone : t.cascade}</p>

  <div class="ex-plots">
    <figure>
      <svg class="ex-svg" viewBox="0 0 560 300" role="img" aria-label={t.label}>
        <ExplorerAxes {box} {x} {y} {locale} xTicks={ticks(0, 0.5, 0.1)} yTicks={ticks(2, 6.5, 1)} xLabel={t.xAxis} yLabel={t.yAxis} yDigits={0} />
        <line class="ex-line ex-c2 ex-dot" x1={box.left} x2={box.right} y1={weak} y2={weak} />
        <text x={box.right - 4} y={weak - 6} text-anchor="end">16/π ≈ {fmt(locale, 16 / Math.PI, 3)}</text>
        <line class="ex-line ex-c3 ex-dash" x1={box.left} x2={box.right} y1={dh} y2={dh} />
        <text x={box.right - 4} y={dh - 6} text-anchor="end">8/π ≈ {fmt(locale, 8 / Math.PI, 3)}</text>
        <path class="ex-line ex-c4 ex-dash" d={push} />
        <path class="ex-line ex-c1" d={exact} />
        {#each marks as [m, e] (m)}<circle class="ex-solid" cx={x(m)} cy={y(e)} r="3.5" />{/each}
        <line class="ex-axis" x1={x(mu)} x2={x(mu)} y1={box.top} y2={box.bottom} />
        <circle class="ex-c1 ex-fill" cx={x(mu)} cy={y(v.energy / mu)} r="5.5" />
      </svg>
      <ul class="ex-legend">
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c1" d="M2 6H26" /></svg>{t.exact}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c4 ex-dash" d="M2 6H26" /></svg>{t.push}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c2 ex-dot" d="M2 6H26" /></svg>{t.weak}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c3 ex-dash" d="M2 6H26" /></svg>{t.denHartog}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><circle class="ex-solid" cx="14" cy="6" r="3.5" /></svg>{t.thresholds}</li>
      </ul>
    </figure>
  </div>

  <dl class="ex-readout" aria-live="polite">
    <div><dt>{t.energy}</dt><dd>{fmt(locale, v.energy, 4)}</dd></div>
    <div><dt>{t.reversals}</dt><dd>{v.reversals}</dd></div>
    <div><dt>{t.dh}</dt><dd>{fmt(locale, v.denHartog, 4)}</dd></div>
    <div><dt>{t.ratio}</dt><dd>{fmt(locale, v.ratio, 2)}×</dd></div>
  </dl>
  <p class="ex-note">{t.note}</p>
</div>
