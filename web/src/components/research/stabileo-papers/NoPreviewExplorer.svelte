<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import ExplorerAxes from './ExplorerAxes.svelte';
  import { fmt, path, scale, ticks } from './explorer-kit';
  import { DELAY_POINTS, FRONTIER, HELD_OUT, PAIR_AT_QUARTER, PREVIEWS, STROKES, THREE_PULSES, delayEffort, frontier, noPreviewStrings, type Family, type Stroke } from './no-preview-explorer';
  import { paperLocale } from './types';

  let {
    stroke = $bindable(0.25),
    preview = $bindable(0),
    family = $bindable('pair'),
    margin = $bindable(-3),
    held = $bindable(0),
  }: { stroke?: Stroke; preview?: number; family?: Family; margin?: number; held?: number } = $props();

  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(noPreviewStrings[locale]);

  const box = { left: 56, right: 290, top: 12, bottom: 222 };
  const fx = scale(0, 0.4, box.left, box.right);
  const fy = scale(1, 2, box.bottom, box.top);
  const curve = $derived(path(PREVIEWS.map((p, i) => [p, FRONTIER[stroke][i]] as const), fx, fy));
  const gamma = $derived(frontier(stroke, preview));
  const separated = $derived(stroke === 0.25 && preview === 0);

  const LOG = [-4.4, -1.9] as const;
  const dx = scale(LOG[0], LOG[1], box.left, box.right);
  const dy = scale(0, 3.3, box.bottom, box.top);
  const log = (v: number) => Math.log10(v);
  const asymptote = (f: Family) => path([[LOG[0], log(delayEffort(f, 10 ** LOG[0]))], [LOG[1], log(delayEffort(f, 10 ** LOG[1]))]], dx, dy);
  const delta = $derived(10 ** margin);
  const effort = $derived(delayEffort(family, delta));

  const qx = scale(-0.5, HELD_OUT.length - 0.5, box.left, box.right);
  const qy = scale(0, 11, box.bottom, box.top);
  const quake = $derived(HELD_OUT[held]);
</script>

<div class="ex">
  <div class="ex-plots">
    <figure>
      <figcaption class="ex-group-label">{t.frontierTitle}</figcaption>
      <div class="ex-controls">
        <div class="ex-control">
          <span class="ex-group-label" id="np-stroke">{t.stroke}</span>
          <div class="ex-chips" role="group" aria-labelledby="np-stroke">
            {#each STROKES as s (s)}
              <button type="button" class="ex-chip" aria-pressed={stroke === s} onclick={() => (stroke = s)}>{fmt(locale, s, 2)} m</button>
            {/each}
          </div>
        </div>
        <div class="ex-control">
          <label for="np-preview">{t.preview}<output for="np-preview">{fmt(locale, preview, 2)} s</output></label>
          <input id="np-preview" type="range" min="0" max="0.4" step="0.05" bind:value={preview} />
        </div>
      </div>
      <svg class="ex-svg" viewBox="0 0 300 262" role="img" aria-label={t.frontierLabel}>
        <ExplorerAxes {box} x={fx} y={fy} {locale} xTicks={ticks(0, 0.4, 0.1)} yTicks={ticks(1, 2, 0.25)} xLabel={t.previewAxis} yLabel={t.ratioAxis} yDigits={2} />
        <path class="ex-line ex-c2" d={curve} />
        {#if stroke === 0.25}
          <circle class="ex-c1 ex-fill" cx={fx(0)} cy={fy(THREE_PULSES)} r="5" />
          <text class="ex-strong" x={fx(0) + 8} y={fy(THREE_PULSES) + 4}>+{fmt(locale, 19.8, 2)}%</text>
          <line class="ex-line ex-c1 ex-dot" x1={fx(0)} x2={fx(0)} y1={fy(PAIR_AT_QUARTER)} y2={fy(THREE_PULSES)} />
        {/if}
        <circle class="ex-c2 ex-fill" cx={fx(preview)} cy={fy(gamma)} r="5" />
      </svg>
      <dl class="ex-readout" aria-live="polite">
        <div><dt>{t.pairRatio}</dt><dd>{fmt(locale, gamma, 4)}</dd></div>
        {#if separated}<div><dt>{t.threePulses}</dt><dd>≥ {fmt(locale, THREE_PULSES, 4)}</dd></div>{/if}
      </dl>
    </figure>

    <figure>
      <figcaption class="ex-group-label">{t.delayTitle}</figcaption>
      <div class="ex-controls">
        <div class="ex-control">
          <span class="ex-group-label" id="np-family">{t.family}</span>
          <div class="ex-chips" role="group" aria-labelledby="np-family">
            {#each ['pair', 'continuum'] as const as f (f)}
              <button type="button" class="ex-chip" aria-pressed={family === f} onclick={() => (family = f)}>{t.families[f]}</button>
            {/each}
          </div>
        </div>
        <div class="ex-control">
          <label for="np-margin">{t.margin}<output for="np-margin">{fmt(locale, delta * 1000, delta < 0.001 ? 3 : 2)} mm</output></label>
          <input id="np-margin" type="range" min="-4.3" max="-1.95" step="0.01" bind:value={margin} />
        </div>
      </div>
      <svg class="ex-svg" viewBox="0 0 300 262" role="img" aria-label={t.delayLabel}>
        <g aria-hidden="true">
          {#each [0, 1, 2, 3] as e (e)}
            <line class="ex-grid" x1={box.left} x2={box.right} y1={dy(e)} y2={dy(e)} />
            <text x={box.left - 6} y={dy(e) + 4} text-anchor="end">10{['⁰', '¹', '²', '³'][e]}</text>
          {/each}
          {#each [-4, -3, -2] as e (e)}
            <line class="ex-grid" x1={dx(e)} x2={dx(e)} y1={box.top} y2={box.bottom} />
            <text x={dx(e)} y={box.bottom + 15} text-anchor="middle">10⁻{['', '', '²', '³', '⁴'][-e]}</text>
          {/each}
          <path class="ex-axis" d="M{box.left} {box.top}V{box.bottom}H{box.right}" />
          <text x={(box.left + box.right) / 2} y={box.bottom + 32} text-anchor="middle">{t.marginAxis}</text>
          <text x={box.left - 36} y={(box.top + box.bottom) / 2} text-anchor="middle" transform="rotate(-90 {box.left - 36} {(box.top + box.bottom) / 2})">{t.effortAxis}</text>
        </g>
        <path class="ex-line ex-c2 {family === 'pair' ? '' : 'ex-dash'}" d={asymptote('pair')} opacity={family === 'pair' ? 1 : 0.45} />
        <path class="ex-line ex-c1 {family === 'continuum' ? '' : 'ex-dash'}" d={asymptote('continuum')} opacity={family === 'continuum' ? 1 : 0.45} />
        {#each DELAY_POINTS as p (p.delta)}
          <line class="ex-line ex-c2" x1={dx(log(p.delta))} x2={dx(log(p.delta))} y1={dy(log(p.pair[0]))} y2={dy(log(p.pair[1]))} />
          <circle class="ex-solid" cx={dx(log(p.delta))} cy={dy(log(p.continuum))} r="3" />
        {/each}
        <line class="ex-axis" x1={dx(margin)} x2={dx(margin)} y1={box.top} y2={box.bottom} />
        <circle class="ex-fill {family === 'pair' ? 'ex-c2' : 'ex-c1'}" cx={dx(margin)} cy={dy(log(effort))} r="5" />
      </svg>
      <dl class="ex-readout" aria-live="polite">
        <div><dt>{t.effort}</dt><dd>{fmt(locale, effort, 1)} m/s²</dd></div>
      </dl>
    </figure>

    <figure>
      <figcaption class="ex-group-label">{t.quakesTitle}</figcaption>
      <div class="ex-controls">
        <div class="ex-control">
          <span class="ex-group-label" id="np-held">{t.quakePreview}</span>
          <div class="ex-chips" role="group" aria-labelledby="np-held">
            {#each HELD_OUT as q, i (q.preview)}
              <button type="button" class="ex-chip" aria-pressed={held === i} onclick={() => (held = i)}>{fmt(locale, q.preview, 2)} s</button>
            {/each}
          </div>
        </div>
      </div>
      <svg class="ex-svg" viewBox="0 0 300 262" role="img" aria-label={t.quakesLabel}>
        <ExplorerAxes {box} x={qx} y={qy} {locale} xTicks={[]} yTicks={ticks(0, 10, 2)} xLabel={t.quakePreview} yLabel={t.quakeRatio} yDigits={0} />
        {#each HELD_OUT as q, i (q.preview)}
          <rect class="ex-fill {held === i ? 'ex-c1' : 'ex-c4'}" x={qx(i) - 14} y={qy(q.high)} width="28" height={qy(0) - qy(q.high)} />
          <text x={qx(i)} y={box.bottom + 15} text-anchor="middle">{fmt(locale, q.preview, q.preview % 1 ? 2 : 0)}</text>
        {/each}
      </svg>
      <dl class="ex-readout" aria-live="polite">
        <div><dt>{t.quakeRatio}</dt><dd>[{fmt(locale, quake.low, 2)}; {fmt(locale, quake.high, 2)}]</dd></div>
      </dl>
    </figure>
  </div>
  <p class="ex-note">{separated ? `${t.threeNote} ` : ''}{t.delayNote} {t.quakeNote}</p>
</div>
