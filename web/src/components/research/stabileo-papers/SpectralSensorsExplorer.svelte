<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { paperLocale } from './types';
  import { MAX_STORIES, MIN_STORIES, SENSOR_MODES, recoverability, sensorFloors, sensorsCopy, type SensorMode } from './spectral-sensors-explorer';

  let n = $state(8);
  let mode = $state<SensorMode>('base');
  let k = $state(3);

  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(sensorsCopy[locale]);
  const fmt = $derived(new Intl.NumberFormat(locale));
  const count = $derived(Math.min(Math.max(k, 2), n));
  const floors = $derived(sensorFloors(mode, n, count));
  const result = $derived(recoverability(mode, n, mode === 'ends' ? 2 : count));
  const verdict = $derived(
    result.recoverable
      ? (mode === 'ends' ? t.okEnds : t.ok).replace('{k}', fmt.format(count))
      : (result.freeDimensions === 1 ? t.familyOne : t.familyMany).replace('{k}', fmt.format(count)).replace('{d}', fmt.format(result.freeDimensions)),
  );

  const GROUND = 300;
  const LEFT = 104;
  const RIGHT = 236;
  const h = $derived(Math.min(48, 270 / n));
  const y = (floor: number) => GROUND - floor * h;
  const thresholdFloor = $derived(mode === 'base' ? result.threshold : mode === 'roof' ? n - result.threshold + 1 : null);
  const aria = $derived(t.aria.replace('{n}', fmt.format(n)).replace('{floors}', floors.map((f) => fmt.format(f)).join(', ')));
</script>

<div class="xp">
  <h3>{t.title}</h3>
  <p class="xp-lead">{t.lead}</p>

  <div class="xp-modes" role="group" aria-label={t.priorLabel}>
    {#each SENSOR_MODES as m (m)}
      <button type="button" class="btn btn-ghost btn-sm" aria-pressed={mode === m} onclick={() => (mode = m)}>{t.modes[m]}</button>
    {/each}
  </div>

  <div class="xp-controls">
    <label>
      <span>{t.stories}</span>
      <input type="range" min={MIN_STORIES} max={MAX_STORIES} step="1" value={n} oninput={(e) => (n = Number(e.currentTarget.value))} />
      <output>{fmt.format(n)}</output>
    </label>
    {#if mode !== 'ends'}
      <label>
        <span>{t.sensors}</span>
        <input type="range" min="2" max={n} step="1" value={count} oninput={(e) => (k = Number(e.currentTarget.value))} />
        <output>{fmt.format(count)}</output>
      </label>
    {:else}
      <p class="xp-fixed">{t.sensorsAlways}</p>
    {/if}
  </div>

  <div class="xp-body">
    <svg viewBox="0 0 320 330" role="img" aria-label={aria} class:ok={result.recoverable} class:bad={!result.recoverable}>
      <title>{aria}</title>
      <line class="ground" x1="80" x2="260" y1={GROUND} y2={GROUND} />
      {#each Array.from({ length: 9 }, (_, i) => i) as i (i)}
        <line class="hatch" x1={88 + i * 20} x2={80 + i * 20} y1={GROUND} y2={GROUND + 10} />
      {/each}
      <text class="label" x="170" y={GROUND + 26} text-anchor="middle">{t.ground}</text>
      {#each Array.from({ length: n }, (_, i) => i + 1) as floor (floor)}
        <line class="col" x1={LEFT + 14} x2={LEFT + 14} y1={y(floor - 1)} y2={y(floor)} />
        <line class="col" x1={RIGHT - 14} x2={RIGHT - 14} y1={y(floor - 1)} y2={y(floor)} />
        <rect class="slab" x={LEFT} y={y(floor) - 3} width={RIGHT - LEFT} height="6" rx="1" />
        <text class="label" x={LEFT - 10} y={y(floor) + 4} text-anchor="end">{fmt.format(floor)}</text>
        {#if floors.includes(floor)}
          <circle class="sensor" cx={RIGHT + 16} cy={y(floor)} r="6" />
        {/if}
      {/each}
      {#if thresholdFloor !== null}
        <line class="threshold" x1={LEFT - 4} x2={RIGHT + 40} y1={y(thresholdFloor)} y2={y(thresholdFloor)} />
        <text class="label threshold-label" x={RIGHT + 40} y={y(thresholdFloor) - 8} text-anchor="end">{mode === 'base' ? 'r*' : 't*'} = {fmt.format(result.threshold)}</text>
      {/if}
    </svg>

    <div class="xp-info">
      <p><span class="xp-k">{t.thresholdLabel}</span> <code>{t.formula[mode]}</code>{#if mode !== 'ends'} = <strong>{fmt.format(result.threshold)}</strong>{/if}</p>
      <p><span class="xp-k">{t.priorLabel}</span> {t.prior[mode]}</p>
      <p class="xp-verdict" class:ok={result.recoverable} class:bad={!result.recoverable} role="status" aria-live="polite">{verdict}</p>
    </div>
  </div>

  <p class="xp-caveat">{t.caveat}</p>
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
    margin: 0 0 0.9rem;
    color: var(--fg-2);
    max-width: 46rem;
  }
  .xp-modes {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-bottom: 0.75rem;
  }
  .xp-modes .btn {
    min-height: 44px;
    white-space: normal;
  }
  .xp-modes .btn[aria-pressed='true'] {
    border-color: var(--lp-accent);
    color: var(--fg);
    background: var(--lp-accent-dim);
  }
  .xp-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.5rem;
    align-items: center;
  }
  .xp-controls label {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 44px;
    color: var(--fg);
  }
  .xp-controls input {
    width: min(14rem, 50vw);
    min-height: 44px;
    accent-color: var(--lp-accent);
  }
  .xp-controls output {
    font: 600 1rem var(--lp-mono);
    min-width: 2ch;
  }
  .xp-fixed {
    margin: 0;
    min-height: 44px;
    display: flex;
    align-items: center;
    color: var(--fg-2);
  }
  .xp-body {
    display: grid;
    gap: 1rem;
    grid-template-columns: minmax(0, 22rem) minmax(0, 1fr);
    align-items: start;
    margin-top: 0.5rem;
  }
  @media (max-width: 640px) {
    .xp-body {
      grid-template-columns: 1fr;
    }
  }
  svg {
    width: 100%;
    height: auto;
    display: block;
  }
  .ground {
    stroke: var(--fg);
    stroke-width: 2;
  }
  .hatch {
    stroke: var(--fg-2);
    stroke-width: 1;
  }
  .col {
    stroke: var(--fg-2);
    stroke-width: 3;
  }
  .slab {
    transition: fill 0.15s;
  }
  .ok .slab {
    fill: var(--ok);
  }
  .bad .slab {
    fill: var(--lp-accent);
  }
  .sensor {
    fill: var(--lp-blue);
    stroke: var(--card);
    stroke-width: 2;
  }
  .threshold {
    stroke: var(--fg);
    stroke-width: 1.2;
    stroke-dasharray: 5 4;
  }
  .label {
    fill: var(--fg-2);
    font: 11px var(--lp-mono);
  }
  .threshold-label {
    fill: var(--fg);
  }
  .xp-info p {
    margin: 0 0 0.6rem;
    line-height: 1.5;
  }
  .xp-k {
    display: block;
    font: 500 0.75rem var(--lp-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .xp-info code {
    font-family: var(--lp-mono);
  }
  .xp-verdict {
    padding: 0.6rem 0.8rem;
    border-left: 4px solid var(--fg-2);
    background: var(--lp-accent-dim);
    color: var(--fg);
  }
  .xp-verdict.ok {
    border-left-color: var(--ok);
    background: none;
  }
  .xp-verdict.bad {
    border-left-color: var(--lp-accent);
  }
  .xp-caveat {
    margin: 0.75rem 0 0;
    font-size: 0.85rem;
    color: var(--fg-2);
  }
</style>
