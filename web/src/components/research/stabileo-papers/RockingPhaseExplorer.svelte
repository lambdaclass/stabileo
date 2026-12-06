<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import ExplorerAxes from './ExplorerAxes.svelte';
  import { fmt, path, sample, scale, ticks, type Point } from './explorer-kit';
  import { ROCKING_BRACKETS, linearFloor, rockingReadout, rockingStrings, singleImpact } from './rocking-phase-explorer';
  import { paperLocale } from './types';

  let { r = $bindable(0.6) }: { r?: number } = $props();

  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(rockingStrings[locale]);
  const box = { left: 56, right: 548, top: 12, bottom: 262 };
  const x = scale(0, 1, box.left, box.right);
  const y = scale(0, 2.2, box.bottom, box.top);
  const flat = path([[0, 2], [0.5, 2]], x, y);
  const impact = path(sample(singleImpact, 0.5, 0.99, 70), x, y);
  const floor = path(sample(linearFloor, 0.05, 1, 120), x, y);
  const bracket = path([[0.5, 2], ...ROCKING_BRACKETS.map((b) => [b.r, b.high] as Point), ...[...ROCKING_BRACKETS].reverse().map((b) => [b.r, b.low] as Point)], x, y) + 'Z';
  const v = $derived(rockingReadout(r));
</script>

<div class="ex">
  <div class="ex-controls">
    <div class="ex-control">
      <label for="rk-r">{t.restitution}<output for="rk-r">{fmt(locale, r, 2)}</output></label>
      <input id="rk-r" type="range" min="0.05" max="0.95" step="0.01" bind:value={r} />
    </div>
    <div class="ex-control">
      <span class="ex-group-label" id="rk-presets">{t.presets}</span>
      <div class="ex-chips" role="group" aria-labelledby="rk-presets">
        {#each [0.3, 0.5, 0.6, 0.75, 0.9] as p (p)}
          <button type="button" class="ex-chip" aria-pressed={Math.abs(r - p) < 0.001} onclick={() => (r = p)}>r = {fmt(locale, p, 2)}</button>
        {/each}
      </div>
    </div>
  </div>

  <p class="ex-badge {v.overturning ? 'ex-c3' : 'ex-c1'}" aria-live="polite">{v.overturning ? t.monotone : t.breaks}</p>

  <div class="ex-plots">
    <figure>
      <svg class="ex-svg" viewBox="0 0 560 300" role="img" aria-label={t.label}>
        <ExplorerAxes {box} {x} {y} {locale} xTicks={ticks(0, 1, 0.1)} yTicks={ticks(0, 2, 0.5)} xLabel={t.xAxis} yLabel={t.yAxis} />
        <path class="ex-c3 ex-soft" d={bracket} />
        <path class="ex-line ex-c4 ex-dot" d={floor} />
        <path class="ex-line ex-c2 ex-dash" d={impact} />
        <path class="ex-line ex-c1" d={flat} />
        {#each ROCKING_BRACKETS as b (b.r)}
          <line class="ex-line ex-c3" x1={x(b.r)} x2={x(b.r)} y1={y(b.low)} y2={y(b.high)} />
        {/each}
        <line class="ex-axis" x1={x(r)} x2={x(r)} y1={box.top} y2={box.bottom} />
        <circle class="ex-solid" cx={x(0.5)} cy={y(2)} r="5" />
        <text class="ex-strong" x={x(0.5)} y={y(2) - 10} text-anchor="middle">r = 1/2</text>
        <circle class="ex-c2 ex-fill" cx={x(r)} cy={y(v.impact)} r="5" />
      </svg>
      <ul class="ex-legend">
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c1" d="M2 6H26" /></svg>{t.flat}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><rect class="ex-c3 ex-soft" x="2" y="1" width="24" height="10" /></svg>{t.bracket}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c2 ex-dash" d="M2 6H26" /></svg>{t.impact}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c4 ex-dot" d="M2 6H26" /></svg>{t.floor}</li>
      </ul>
    </figure>
  </div>

  <dl class="ex-readout" aria-live="polite">
    <div><dt>{t.exact}</dt><dd>{v.overturning ? '2' : '< 2'}</dd></div>
    <div><dt>{t.witness}</dt><dd>{fmt(locale, v.witness, 5)}</dd></div>
    <div><dt>{t.computed}</dt><dd>{fmt(locale, v.impact, 4)}</dd></div>
    {#if v.bracket}
      <div><dt>{t.certified} {fmt(locale, v.bracket.r, 2)}</dt><dd>[{fmt(locale, v.bracket.low, 5)}; {fmt(locale, v.bracket.high, 5)}]</dd></div>
    {:else}
      <div><dt>{t.proved}</dt><dd>{fmt(locale, v.floor, 4)}</dd></div>
    {/if}
  </dl>
  <p class="ex-note">{t.note}</p>
</div>
