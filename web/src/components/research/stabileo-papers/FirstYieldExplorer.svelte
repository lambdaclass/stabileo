<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import ExplorerAxes from './ExplorerAxes.svelte';
  import { fmt, path, sample, scale, ticks, type Point } from './explorer-kit';
  import { FIRST_YIELD_DEFAULTS, backbone, firstYield, firstYieldStrings, shiftedBranch } from './first-yield-explorer';
  import { paperLocale } from './types';

  let {
    theta = $bindable(FIRST_YIELD_DEFAULTS.theta),
    alpha = $bindable(FIRST_YIELD_DEFAULTS.alpha),
    offset = $bindable(FIRST_YIELD_DEFAULTS.offset),
  }: { theta?: number; alpha?: number; offset?: number } = $props();

  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(firstYieldStrings[locale]);
  const box = { left: 56, right: 548, top: 12, bottom: 262 };
  const Q = [-1.5, 6] as const;
  const x = scale(Q[0], Q[1], box.left, box.right);
  const y = scale(-1.1, 1.1, box.bottom, box.top);
  const s = $derived({ theta, alpha, offset });
  const r = $derived(firstYield(s));
  const spine = $derived(path(sample((q) => backbone(q, s), Q[0], Q[1], 150), x, y));
  const branch = $derived(path(sample((q) => shiftedBranch(q, s), offset - 1, offset + 1, 2), x, y));
  const end = $derived(Math.min(r.collapse ?? Q[1], Q[1]));
  const area = $derived(path([[0, 0], ...sample((q) => backbone(q, s), 0, end, 80), [end, 0]] as Point[], x, y) + 'Z');
  const triangle = $derived(path([[0, 0], [1, 1 - theta], [1, 0]], x, y) + 'Z');
</script>

<div class="ex">
  <div class="ex-controls">
    <div class="ex-control">
      <label for="fy-theta">{t.theta}<output for="fy-theta">{fmt(locale, theta, 2)}</output></label>
      <input id="fy-theta" type="range" min="0.05" max="0.45" step="0.01" bind:value={theta} />
    </div>
    <div class="ex-control">
      <label for="fy-alpha">{t.alpha}<output for="fy-alpha">{fmt(locale, alpha, 2)}</output></label>
      <input id="fy-alpha" type="range" min="0" max="0.45" step="0.01" bind:value={alpha} />
    </div>
    <div class="ex-control">
      <label for="fy-offset">{t.offset}<output for="fy-offset">{fmt(locale, offset, 2)}</output></label>
      <input id="fy-offset" type="range" min="0" max="0.8" step="0.01" bind:value={offset} />
    </div>
  </div>

  <p class="ex-badge {r.softening ? 'ex-c1' : 'ex-c3'}" aria-live="polite">{r.softening ? t.clock : t.transition}</p>

  <div class="ex-plots">
    <figure>
      <svg class="ex-svg" viewBox="0 0 560 300" role="img" aria-label={t.label}>
        <defs><clipPath id="fy-clip"><rect x={box.left} y={box.top} width={box.right - box.left} height={box.bottom - box.top} /></clipPath></defs>
        <ExplorerAxes {box} {x} {y} {locale} xTicks={ticks(-1, 6, 1)} yTicks={ticks(-1, 1, 0.5)} xLabel={t.xAxis} yLabel={t.yAxis} xDigits={0} />
        <g clip-path="url(#fy-clip)">
          {#if r.softening}<path class="ex-c1 ex-soft" d={area} />{/if}
          <path class="ex-c3 ex-soft" d={triangle} />
          <line class="ex-axis" x1={box.left} x2={box.right} y1={y(0)} y2={y(0)} />
          <path class="ex-line ex-c1" d={spine} />
          <path class="ex-line ex-c2 ex-dash" d={branch} />
          <circle class="ex-c2 ex-fill" cx={x(r.rest)} cy={y(0)} r="5" />
          {#if r.collapse !== null && r.collapse <= Q[1]}
            <circle class="ex-solid" cx={x(r.collapse)} cy={y(0)} r="5" />
            <text class="ex-strong" x={x(r.collapse)} y={y(0) - 10} text-anchor="middle">{t.collapse}</text>
          {/if}
        </g>
      </svg>
      <ul class="ex-legend">
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c1" d="M2 6H26" /></svg>{t.virgin}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c2 ex-dash" d="M2 6H26" /></svg>{t.shifted}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><rect class="ex-c3 ex-soft" x="2" y="1" width="24" height="10" /></svg>{t.barrier}</li>
        {#if r.softening}<li><svg viewBox="0 0 28 12" aria-hidden="true"><rect class="ex-c1 ex-soft" x="2" y="1" width="24" height="10" /></svg>{t.post}</li>{/if}
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><circle class="ex-c2 ex-fill" cx="14" cy="6" r="4" /></svg>{t.rest}</li>
      </ul>
    </figure>
  </div>

  <dl class="ex-readout" aria-live="polite">
    <div><dt>{t.exponent}</dt><dd>1 − θ = {fmt(locale, r.exponent, 2)}</dd></div>
    <div><dt>{t.deterministic}</dt><dd>{r.collapse === null ? t.noCollapse : `${fmt(locale, r.collapse, 2)}×`}</dd></div>
    <div><dt>{t.forward}</dt><dd>{r.forward === null ? t.ratchetOff : `${fmt(locale, r.forward, 2)}×`}</dd></div>
    <div><dt>{t.reverse}</dt><dd>{r.reverse === null ? t.ratchetOff : `${fmt(locale, r.reverse, 2)}×`}</dd></div>
  </dl>
  <p class="ex-note">{t.note}</p>
</div>
