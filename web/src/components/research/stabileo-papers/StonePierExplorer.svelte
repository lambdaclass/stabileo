<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import ExplorerAxes from './ExplorerAxes.svelte';
  import { fmt, path, sample, scale, ticks } from './explorer-kit';
  import { MU_DROP, associative, exactCollapse, levelOne, pierReadout, pierStrings } from './stone-pier-explorer';
  import { paperLocale } from './types';

  let { mu = $bindable(0.71) }: { mu?: number } = $props();

  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(pierStrings[locale]);
  const v = $derived(pierReadout(mu));

  const u = 52;
  const sx = (m: number) => 40 + m * u;
  const sy = (m: number) => 215 - m * u;

  const box = { left: 44, right: 290, top: 12, bottom: 222 };
  const x = scale(0.4, 1.2, box.left, box.right);
  const y = scale(1.5, 7.5, box.bottom, box.top);
  const exact = path(sample(exactCollapse, 0.4, 1.2, 200), x, y);
  const below = path(sample(levelOne, 0.4, MU_DROP, 80), x, y);
  const above = path(sample(levelOne, MU_DROP + 1e-9, 1.2, 120), x, y);
  const assoc = path(sample(associative, 0.4, 1.2, 80), x, y);
  const presets = [0.6, MU_DROP, 1];
</script>

<div class="ex">
  <div class="ex-controls">
    <div class="ex-control">
      <label for="sp-mu">{t.friction}<output for="sp-mu">{fmt(locale, mu, 4)}</output></label>
      <input id="sp-mu" type="range" min="0.4" max="1.2" step="0.001" bind:value={mu} />
    </div>
    <div class="ex-control">
      <span class="ex-group-label" id="sp-presets">{t.presets}</span>
      <div class="ex-chips" role="group" aria-labelledby="sp-presets">
        {#each presets as p (p)}
          <button type="button" class="ex-chip" aria-pressed={Math.abs(mu - p) < 1e-4} onclick={() => (mu = p)}>μ = {p === MU_DROP ? '1/√2' : fmt(locale, p, 2)}</button>
        {/each}
      </div>
    </div>
  </div>

  <p class="ex-badge {v.split ? 'ex-c1' : 'ex-c3'}" aria-live="polite">{v.split ? t.broken : t.safe}</p>

  <div class="ex-plots">
    <figure>
      <svg class="ex-svg" viewBox="0 0 300 260" role="img" aria-label={t.sketchLabel}>
        <line class="ex-axis" x1="10" x2="290" y1={sy(0)} y2={sy(0)} />
        <rect class="ex-c2 ex-soft" x={sx(0)} y={sy(3)} width={u} height={3 * u} />
        <rect class="ex-line ex-c2" x={sx(0)} y={sy(3)} width={u} height={3 * u} />
        <rect class="ex-c4 ex-soft" x={sx(1)} y={sy(1.5)} width={2 * u} height={1.5 * u} />
        <rect class="ex-line ex-c4" x={sx(1)} y={sy(1.5)} width={2 * u} height={1.5 * u} />
        <text class="ex-strong" x={sx(0.5)} y={sy(2.6)} text-anchor="middle">{t.pier}</text>
        <text class="ex-strong" x={sx(2)} y={sy(0.75) + 4} text-anchor="middle">{t.buttress}</text>
        <path class="ex-line ex-c1" d="M{sx(-0.6)} {sy(1.5)}H{sx(0.3)}M{sx(0.3) - 7} {sy(1.5) - 5}L{sx(0.3)} {sy(1.5)}L{sx(0.3) - 7} {sy(1.5) + 5}" />
        <text class="ex-strong" x={sx(-0.45)} y={sy(1.5) - 8}>λ</text>
        <line class="ex-line {v.split ? 'ex-c1' : 'ex-c4'}" x1={sx(0)} x2={sx(1)} y1={sy(0)} y2={sy(0)} stroke-width="5" />
        <text x={sx(0.5)} y={sy(0) + 16} text-anchor="middle">{t.joint}</text>
        {#if v.split}
          <path class="ex-line ex-c1" d="M{sx(0.5)} {sy(0) + 26}h-24m6 -5l-6 5l6 5M{sx(0.5)} {sy(0) + 26}h24m-6 -5l6 5l-6 5" />
          <text class="ex-strong" x={sx(0.5) + 32} y={sy(0) + 30}>{t.split}</text>
          <text x="150" y="16" text-anchor="middle">{t.unloads}</text>
          <text x="150" y="30" text-anchor="middle">{fmt(locale, v.hanging![0], 2)} ≤ λ ≤ {fmt(locale, v.hanging![1], 2)}</text>
        {/if}
      </svg>
    </figure>
    <figure>
      <svg class="ex-svg" viewBox="0 0 300 262" role="img" aria-label={t.curveLabel}>
        <ExplorerAxes {box} {x} {y} {locale} xTicks={ticks(0.4, 1.2, 0.2)} yTicks={ticks(2, 7, 1)} xLabel={t.xAxis} yLabel={t.yAxis} yDigits={0} />
        <line class="ex-grid" x1={x(MU_DROP)} x2={x(MU_DROP)} y1={box.top} y2={box.bottom} />
        <path class="ex-line ex-c4 ex-dash" d={assoc} />
        <path class="ex-line ex-c3" d={exact} />
        <path class="ex-line ex-c1" d={below} />
        <path class="ex-line ex-c1" d={above} />
        <line class="ex-line ex-c1 ex-dot" x1={x(MU_DROP)} x2={x(MU_DROP)} y1={y(levelOne(MU_DROP))} y2={y(levelOne(MU_DROP + 1e-9))} />
        <text class="ex-strong" x={x(MU_DROP) + 6} y={y(2.4)}>{t.drop}</text>
        <line class="ex-axis" x1={x(mu)} x2={x(mu)} y1={box.top} y2={box.bottom} />
        <circle class="ex-c3 ex-fill" cx={x(mu)} cy={y(v.exact)} r="5" />
        <circle class="ex-c1 ex-fill" cx={x(mu)} cy={y(v.level)} r="5" />
      </svg>
      <ul class="ex-legend">
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c3" d="M2 6H26" /></svg>{t.exact}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c1" d="M2 6H26" /></svg>{t.level}</li>
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line ex-c4 ex-dash" d="M2 6H26" /></svg>{t.assoc}</li>
      </ul>
    </figure>
  </div>

  <dl class="ex-readout" aria-live="polite">
    <div><dt>{t.exactValue}</dt><dd>{fmt(locale, v.exact, 4)}</dd></div>
    <div><dt>{t.levelValue}</dt><dd>{fmt(locale, v.level, 4)}</dd></div>
    <div><dt>{t.gap}</dt><dd>{fmt(locale, v.gap, 4)}</dd></div>
    <div><dt>{t.assocValue}</dt><dd>+{fmt(locale, v.unsafe, 1)}%</dd></div>
  </dl>
  <p class="ex-note">{t.note}</p>
</div>
