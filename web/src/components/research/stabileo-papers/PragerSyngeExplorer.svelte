<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { paperLocale } from './types';
  import { CANTILEVER, FICHERA, GAUGE_MAX, NUMBER_LOCALE, PRAGER_COPY, SCALE, fill, scaleX, scaleY, scalingPath } from './prager-synge-explorer';

  const locale = $derived(paperLocale(publicI18n.locale));
  const copy = $derived(PRAGER_COPY[locale]);
  const int = $derived(new Intl.NumberFormat(NUMBER_LOCALE[locale]));
  const pct = $derived(new Intl.NumberFormat(NUMBER_LOCALE[locale], { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const sec = $derived(new Intl.NumberFormat(NUMBER_LOCALE[locale], { minimumFractionDigits: 3, maximumFractionDigits: 3 }));
  const log = $derived(new Intl.NumberFormat(NUMBER_LOCALE[locale], { maximumFractionDigits: 1 }));

  let level = $state(FICHERA.length - 1);
  let mesh = $state(CANTILEVER.length - 1);

  const f = $derived(FICHERA[level]);
  const c = $derived(CANTILEVER[mesh]);
  const ficheraStatus = $derived(fill(copy.ficheraStatus, { level: f.level, subTets: int.format(f.subTets), bound: f.primalBound, primal: pct.format(f.primal), check: sec.format(f.check) }));
  const scalingStatus = $derived(fill(copy.scalingStatus, { subTets: int.format(c.subTets), dofs: int.format(c.dofs), check: sec.format(c.check), primal: pct.format(c.primal) }));

  const G = { w: 560, h: 114, left: 12, right: 12 };
  const gx = (value: number) => G.left + (value / GAUGE_MAX) * (G.w - G.left - G.right);
  const gaugeTicks = [0, 20, 40, 60];
  const path = scalingPath();
  const xTicks = [1000, 10000];
  const yTicks = [1, 10];
</script>

<div class="xp">
  <h3>{copy.title}</h3>
  <p class="xp-lead">{copy.lead}</p>

  <section class="xp-part">
    <h4>{copy.fichera}</h4>
    <label for="ps-level">{copy.ficheraSlider}</label>
    <div class="xp-row">
      <input id="ps-level" type="range" min="0" max={FICHERA.length - 1} step="1" value={level} oninput={(event) => (level = Number(event.currentTarget.value))} aria-valuetext={f.level} />
      <output for="ps-level">{f.level}</output>
    </div>
    <dl class="xp-stats">
      <div><dt>{copy.subTets}</dt><dd>{int.format(f.subTets)}</dd></div>
      <div><dt>{copy.dofs}</dt><dd>{int.format(f.dofs)}</dd></div>
      <div><dt>{copy.primal}</dt><dd>{f.primalBound} {pct.format(f.primal)}%</dd></div>
      <div><dt>{copy.midpoint}</dt><dd>{f.midpointBound} {pct.format(f.midpoint)}%</dd></div>
      <div><dt>{copy.check}</dt><dd>{sec.format(f.check)} s</dd></div>
    </dl>
    <svg class="xp-svg" viewBox="0 0 {G.w} {G.h}" role="img" aria-label={copy.ficheraAria}>
      <title>{copy.ficheraAria}</title>
      {#each gaugeTicks as t (t)}
        <line class="grid" x1={gx(t)} x2={gx(t)} y1="16" y2="90" />
        <text class="tick" x={gx(t)} y="108" text-anchor="middle">{t}%</text>
      {/each}
      <line class="start" x1={gx(FICHERA[0].primal)} x2={gx(FICHERA[0].primal)} y1="16" y2="44" />
      <text class="bar-label" x={gx(0)} y="12">{copy.primal}</text>
      <rect class="track" x={gx(0)} y="18" width={gx(GAUGE_MAX) - gx(0)} height="22" rx="3" />
      <rect class="bar-primal" x={gx(0)} y="18" width={gx(f.primal) - gx(0)} height="22" rx="3" />
      <text class="bar-value" x={gx(f.primal) + 6} y="34">{f.primalBound} {pct.format(f.primal)}%</text>
      <text class="bar-label" x={gx(0)} y="58">{copy.midpoint}</text>
      <rect class="track" x={gx(0)} y="64" width={gx(GAUGE_MAX) - gx(0)} height="22" rx="3" />
      <rect class="bar-mid" x={gx(0)} y="64" width={gx(f.midpoint) - gx(0)} height="22" rx="3" />
      <text class="bar-value" x={gx(f.midpoint) + 6} y="80">{f.midpointBound} {pct.format(f.midpoint)}%</text>
    </svg>
    <p class="xp-status" role="status" aria-live="polite">{ficheraStatus}</p>
    <p class="xp-note">{copy.boundNote}</p>
  </section>

  <section class="xp-part">
    <h4>{copy.scaling}</h4>
    <label for="ps-mesh">{copy.scalingSlider}</label>
    <div class="xp-row">
      <input id="ps-mesh" type="range" min="0" max={CANTILEVER.length - 1} step="1" value={mesh} oninput={(event) => (mesh = Number(event.currentTarget.value))} aria-valuetext={int.format(c.subTets)} />
      <output for="ps-mesh">{int.format(c.subTets)}</output>
    </div>
    <svg class="xp-svg" viewBox="0 0 {SCALE.w} {SCALE.h}" role="img" aria-label={copy.scalingAria}>
      <title>{copy.scalingAria}</title>
      {#each yTicks as t (t)}
        <line class="grid" x1={SCALE.left} x2={SCALE.w - SCALE.right} y1={scaleY(t)} y2={scaleY(t)} />
        <text class="tick" x={SCALE.left - 8} y={scaleY(t) + 4} text-anchor="end">{log.format(t)}</text>
      {/each}
      {#each xTicks as t (t)}
        <line class="grid" x1={scaleX(t)} x2={scaleX(t)} y1={SCALE.top} y2={SCALE.h - SCALE.bottom} />
        <text class="tick" x={scaleX(t)} y={SCALE.h - SCALE.bottom + 16} text-anchor="middle">{int.format(t)}</text>
      {/each}
      <path class="scaling" d={path} fill="none" />
      {#each CANTILEVER as row, i (row.subTets)}
        <circle class={i === mesh ? 'pt pt-on' : 'pt'} cx={scaleX(row.subTets)} cy={scaleY(row.check)} r={i === mesh ? 8 : 5} />
      {/each}
      <text class="axis-label" x={(SCALE.left + SCALE.w - SCALE.right) / 2} y={SCALE.h - 6} text-anchor="middle">{copy.axisSubTets}</text>
      <text class="axis-label" x="14" y={(SCALE.top + SCALE.h - SCALE.bottom) / 2} text-anchor="middle" transform="rotate(-90 14 {(SCALE.top + SCALE.h - SCALE.bottom) / 2})">{copy.axisCheck}</text>
    </svg>
    <p class="xp-status" role="status" aria-live="polite">{scalingStatus}</p>
  </section>

  <section class="xp-part">
    <h4>{copy.pipeline}</h4>
    <svg class="xp-svg" viewBox="0 0 720 170" role="img" aria-label={copy.pipelineAria}>
      <title>{copy.pipelineAria}</title>
      <defs>
        <marker id="ps-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path class="arrowhead" d="M0 0 L10 5 L0 10 z" />
        </marker>
      </defs>
      <rect class="box box-untrusted" x="8" y="55" width="170" height="60" rx="6" />
      <text class="box-title" x="93" y="81" text-anchor="middle">{copy.solver[0]}</text>
      <text class="box-sub" x="93" y="100" text-anchor="middle">{copy.solver[1]}</text>
      <line class="arrow" x1="180" y1="85" x2="206" y2="85" marker-end="url(#ps-arrow)" />
      <rect class="box" x="208" y="55" width="190" height="60" rx="6" />
      <text class="box-title" x="303" y="81" text-anchor="middle">{copy.exact[0]}</text>
      <text class="box-sub" x="303" y="100" text-anchor="middle">{copy.exact[1]}</text>
      <line class="arrow" x1="400" y1="85" x2="426" y2="85" marker-end="url(#ps-arrow)" />
      <rect class="box box-trusted" x="428" y="55" width="160" height="60" rx="6" />
      <text class="box-title" x="508" y="81" text-anchor="middle">{copy.checker[0]}</text>
      <text class="box-sub" x="508" y="100" text-anchor="middle">{copy.checker[1]}</text>
      <path class="arrow" d="M590 75 L610 45" fill="none" marker-end="url(#ps-arrow)" />
      <path class="arrow" d="M590 95 L610 125" fill="none" marker-end="url(#ps-arrow)" />
      <rect class="box box-accept" x="612" y="12" width="100" height="52" rx="6" />
      <text class="box-title" x="662" y="35" text-anchor="middle">{copy.accept[0]}</text>
      <text class="box-sub" x="662" y="53" text-anchor="middle">{copy.accept[1]}</text>
      <rect class="box box-reject" x="612" y="106" width="100" height="52" rx="6" />
      <text class="box-title" x="662" y="129" text-anchor="middle">{copy.reject[0]}</text>
      <text class="box-sub" x="662" y="147" text-anchor="middle">{copy.reject[1]}</text>
    </svg>
  </section>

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
  h4 {
    font-size: 1rem;
    color: var(--fg);
    margin: 0 0 0.4rem;
  }
  .xp-lead {
    margin: 0 0 0.75rem;
    color: var(--fg-2);
    max-width: 46rem;
  }
  .xp-part {
    padding: 0.75rem 0;
    border-top: 1px solid var(--card-hair);
  }
  label {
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
    min-width: 5rem;
    text-align: right;
  }
  .xp-stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: 0.5rem;
    margin: 0.5rem 0;
  }
  .xp-stats div {
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--card-hair);
    border-radius: 4px;
  }
  .xp-stats dt {
    font-size: 0.8rem;
    color: var(--fg-2);
  }
  .xp-stats dd {
    margin: 0;
    font: 600 1rem var(--lp-mono);
    color: var(--fg);
  }
  .xp-svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .grid {
    stroke: var(--hair);
  }
  .tick,
  .axis-label,
  .bar-label,
  .bar-value {
    fill: var(--fg-2);
    font: 12px var(--lp-mono);
  }
  .axis-label,
  .bar-label,
  .bar-value {
    fill: var(--fg);
  }
  .bar-value {
    font-weight: 600;
  }
  .track {
    fill: var(--hair);
  }
  .bar-primal {
    fill: var(--lp-accent);
  }
  .bar-mid {
    fill: var(--lp-blue);
  }
  .start {
    stroke: var(--fg-2);
    stroke-dasharray: 3 3;
  }
  .scaling {
    stroke: var(--fg-2);
    stroke-width: 2;
  }
  .pt {
    fill: var(--fg-2);
    transition: fill 0.2s;
  }
  .pt-on {
    fill: var(--lp-accent);
  }
  .box {
    fill: var(--card);
    stroke: var(--fg-2);
    stroke-width: 1.5;
  }
  .box-untrusted {
    stroke-dasharray: 5 4;
  }
  .box-trusted,
  .box-accept {
    stroke: var(--ok);
    stroke-width: 2;
  }
  .box-reject {
    stroke: var(--lp-accent);
    stroke-width: 2;
  }
  .box-title {
    fill: var(--fg);
    font-size: 14px;
    font-weight: 600;
  }
  .box-sub {
    fill: var(--fg-2);
    font-size: 12px;
  }
  .arrow {
    stroke: var(--fg-2);
    stroke-width: 1.5;
  }
  .arrowhead {
    fill: var(--fg-2);
  }
  .xp-status {
    margin: 0.4rem 0 0;
    color: var(--fg);
    max-width: 46rem;
  }
  .xp-note,
  .xp-caveat {
    margin: 0.4rem 0 0;
    font-size: 0.85rem;
    color: var(--fg-2);
    max-width: 46rem;
  }
</style>
