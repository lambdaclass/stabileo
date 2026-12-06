<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import ExplorerAxes from './ExplorerAxes.svelte';
  import { ASSOCIATIVE_LOAD, DAVIS_CASES, DIP_DEG, FRICTION_DEG, TRUE_LOAD, UNSAFE_FROM_DEG, davisLoad, davisReadout, davisStrings, trueLoad } from './davis-soil-explorer';
  import { fmt, path, sample, scale, ticks, type Point } from './explorer-kit';
  import { paperLocale } from './types';

  let { psi = $bindable(DAVIS_CASES[1]) }: { psi?: number } = $props();

  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(davisStrings[locale]);
  const box = { left: 56, right: 548, top: 12, bottom: 262 };
  const x = scale(0, FRICTION_DEG, box.left, box.right);
  const y = scale(1.7, 2.7, box.bottom, box.top);
  const r = $derived(davisReadout(psi));
  const davis = path(sample(davisLoad, 0, FRICTION_DEG, 120), x, y);
  const realCertified = path([[0, TRUE_LOAD], [DIP_DEG, TRUE_LOAD]], x, y);
  const realComputed = path([[DIP_DEG, ASSOCIATIVE_LOAD], [FRICTION_DEG, ASSOCIATIVE_LOAD]], x, y);
  const associative = path([[0, ASSOCIATIVE_LOAD], [FRICTION_DEG, ASSOCIATIVE_LOAD]], x, y);
  const band = path([...sample(davisLoad, UNSAFE_FROM_DEG, DIP_DEG, 40), [DIP_DEG, TRUE_LOAD], [UNSAFE_FROM_DEG, TRUE_LOAD]] as Point[], x, y) + 'Z';
  const presets = [0, UNSAFE_FROM_DEG, DAVIS_CASES[1], DIP_DEG, FRICTION_DEG];
  const sign = (v: number) => (v >= 0 ? '+' : '−');
</script>

<div class="ex">
  <div class="ex-controls">
    <div class="ex-control">
      <label for="dv-psi">{t.psi}<output for="dv-psi">{fmt(locale, psi, 2)}° · ψ/φ = {fmt(locale, psi / FRICTION_DEG, 2)}</output></label>
      <input id="dv-psi" type="range" min="0" max={FRICTION_DEG} step="0.01" bind:value={psi} />
    </div>
    <div class="ex-control">
      <span class="ex-group-label" id="dv-presets">{t.presets}</span>
      <div class="ex-chips" role="group" aria-labelledby="dv-presets">
        {#each presets as p (p)}
          <button type="button" class="ex-chip" aria-pressed={Math.abs(psi - p) < 0.005} onclick={() => (psi = p)}>{fmt(locale, p, 2)}°</button>
        {/each}
      </div>
    </div>
  </div>

  <p class="ex-badge {r.unsafe ? 'ex-c1' : 'ex-c3'}" aria-live="polite">{r.unsafe ? t.unsafe : t.safe}</p>

  <div class="ex-plots">
    <figure>
      <svg class="ex-svg" viewBox="0 0 560 300" role="img" aria-label={t.label}>
        <ExplorerAxes {box} {x} {y} {locale} xTicks={ticks(0, 35, 5)} yTicks={ticks(1.8, 2.6, 0.2)} xLabel={t.xAxis} yLabel={t.yAxis} xDigits={0} />
        <path class="ex-c1 ex-soft" d={band} />
        <line class="ex-grid" x1={x(DIP_DEG)} x2={x(DIP_DEG)} y1={box.top} y2={box.bottom} />
        <text x={x(DIP_DEG) + 4} y={box.bottom - 6}>{t.dip} {fmt(locale, DIP_DEG, 2)}°</text>
        <path class="ex-line ex-c4 ex-dash" d={associative} />
        <path class="ex-line ex-c3" d={realCertified} />
        <path class="ex-line ex-c3 ex-dot" d={realComputed} />
        <path class="ex-line ex-c2" d={davis} />
        <line class="ex-axis" x1={x(psi)} x2={x(psi)} y1={y(r.real)} y2={y(r.davis)} />
        <circle class="ex-c3 ex-fill" cx={x(psi)} cy={y(trueLoad(psi))} r="5" />
        <circle class="ex-c2 ex-fill" cx={x(psi)} cy={y(r.davis)} r="5" />
      </svg>
      <ul class="ex-legend">
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c2" d="M2 6H26" /></svg>{t.davis}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c3" d="M2 6H26" /></svg>{t.real}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c3 ex-dot" d="M2 6H26" /></svg>{t.realComputed}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c4 ex-dash" d="M2 6H26" /></svg>{t.associative}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><rect class="ex-c1 ex-soft" x="2" y="1" width="24" height="10" /></svg>{t.unsafeBand}</li>
      </ul>
    </figure>
  </div>

  <dl class="ex-readout" aria-live="polite">
    <div><dt>{t.davisLoad}</dt><dd>{fmt(locale, r.davis, 4)}</dd></div>
    <div><dt>{t.realLoad}</dt><dd>{fmt(locale, r.real, 4)}</dd></div>
    <div><dt>{t.davisGap}</dt><dd>{sign(r.davisGap)}{fmt(locale, Math.abs(r.davisGap), 2)}%</dd></div>
    <div><dt>{t.associativeGap}</dt><dd>+{fmt(locale, r.associativeGap, 1)}%</dd></div>
  </dl>
  <p class="ex-note">{r.belowDip ? t.certified : t.computed}. {t.note}</p>
</div>
