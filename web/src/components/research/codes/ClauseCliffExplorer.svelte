<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import ExplorerAxes from '../stabileo-papers/ExplorerAxes.svelte';
  import { clamp, fmt, path, scale, ticks } from '../stabileo-papers/explorer-kit';
  import { GROUPS, column, factors, girder, grid, groupOf, partitions, scenario, shear, snap, snow, torsion, zoneFloors, type ScenarioId, type SeriesKey } from './cliffs';
  import { EXPLORER_STRINGS } from './copy-explorer';
  import { leanUrl } from './data';
  import { auditLocale } from './i18n';

  let { scenarioId = $bindable('shear'), value = $bindable() }: { scenarioId?: ScenarioId; value?: number } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const t = $derived(EXPLORER_STRINGS[locale]);
  const s = $derived(scenario(scenarioId));
  const group = $derived(groupOf(scenarioId));
  const c = $derived(t.scenarios[scenarioId]);
  const x = $derived(snap(s, value ?? s.initial));

  let width = $state(600);
  const W = $derived(Math.max(300, width - 1));
  const H = 300;
  const box = $derived({ left: 58, right: W - 14, top: 24, bottom: H - 46 });
  const sx = $derived(scale(s.min, s.max, box.left, box.right));
  const sy = $derived(scale(s.yMin, s.yMax, box.bottom, box.top));
  const fy = $derived((v: number) => sy(clamp(v, s.yMin, s.yMax)));
  const curves = $derived.by(() => {
    const xs = grid(s);
    return s.series.map((series) => ({ key: series.key, d: path(xs.map((u) => [u, series.f(u)] as const), sx, fy) }));
  });
  const points = $derived(s.series.map((series) => ({ key: series.key, cy: fy(series.f(x)) })));
  const marks = $derived(
    s
      .breakpoints()
      .map((b, i) => ({ x: sx(b), label: c.marks[i] ?? '' }))
      .filter((m) => m.label !== ''),
  );
  const digits = (step: number) => (step >= 1 ? 0 : step >= 0.1 ? 1 : 2);

  const TONES: Record<SeriesKey, string> = { printed: 'ex-c1', printedAlt: 'ex-c1 ex-dash', baseline: 'ex-c4 ex-dash', reference: 'ex-c3' };
  const tone = (key: SeriesKey) => (s.id === 'column' && key === 'reference' ? 'ex-c4 ex-dot' : s.id === 'factors' && key === 'printedAlt' ? 'ex-c2' : TONES[key]);

  const n = (v: number, d: number) => fmt(locale, Math.round(v * 10 ** d + Math.sign(v) * 1e-6) / 10 ** d, d);
  const pct = (v: number) => `${v >= 0 ? '+' : ''}${fmt(locale, v * 100, 1)}%`;
  const load = (v: number) => `${n(v, 2)} kN/m²`;

  type View = { state: string; alarm: boolean; values: string[] };

  const view: View = $derived.by(() => {
    switch (s.id) {
      case 'shear': {
        const crit = shear.fcCrit();
        const at = shear.atCrit();
        const v19 = shear.vn19(x);
        const v25 = shear.vn25(x);
        return {
          state: x <= crit ? 'below' : 'above',
          alarm: x > crit,
          values: [`${n(crit, 2)} MPa`, `${n(v19, 1)} kN (${pct(v19 / at - 1)} ${t.vsCrit})`, `${n(v25, 1)} kN (${pct(v25 / at - 1)} ${t.vsCrit})`],
        };
      }
      case 'partition': {
        const total = partitions.asce(x);
        const ref = partitions.asce(3.8);
        return {
          state: x < 3.83 ? 'below' : total < ref ? 'drop' : 'recovered',
          alarm: x >= 3.83 && total < ref,
          values: [load(total), pct(total / ref - 1), load(partitions.cirsoc(x)), load(partitions.taper(x))],
        };
      }
      case 'snow': {
        const p = snow.asce(x);
        return {
          state: x < 15 ? 'low' : 'cliff',
          alarm: x >= 15 && x < 20,
          values: [load(p), pct(p / snow.asce(14.9) - 1), load(snow.taper(x))],
        };
      }
      case 'torsion': {
        const d = torsion(x);
        return {
          state: x <= 1.2 ? 'none' : x <= 2 ? 'rising' : 'cliff',
          alarm: x > 2,
          values: [n(d, 2), `${n(5 * d, 1)}%`, pct(d / torsion(2) - 1)],
        };
      }
      case 'factors':
        return {
          state: x < 2 ? 'below' : x <= 4 ? 'sp20' : 'both',
          alarm: x >= 2,
          values: [
            `${n(factors.sp20(x), 2)} kPa (γf = ${n(x < 2 ? 1.3 : 1.2, 1)})`,
            `${n(factors.gb(x), 2)} kPa (γQ = ${n(x <= 4 ? 1.5 : 1.4, 1)})`,
            `${n(factors.tcvn(x), 2)} kPa (γf = ${n(1.3, 1)})`,
          ],
        };
      case 'zones': {
        const z2 = zoneFloors.zone2();
        const z3 = zoneFloors.zone3(x);
        const z4 = zoneFloors.zone4(x);
        return {
          state: z3 < z2 && z4 < z2 ? 'both' : z3 < z2 ? 'three' : 'none',
          alarm: z3 < z2,
          values: [n(z2, 4), `${n(z3, 4)} (${pct(z3 / z2 - 1)} ${t.vsZone2})`, `${n(z4, 4)} (${pct(z4 / z2 - 1)} ${t.vsZone2})`, n(zoneFloors.zone3Fixed(x), 4)],
        };
      }
      case 'column': {
        const u61 = column.u661(x);
        const u62 = column.u662(x);
        const passes = column.passes(x);
        return {
          state: passes ? 'pass' : u61 > 1 && u62 > 1 ? 'failBoth' : u61 > 1 ? 'fail661' : 'fail',
          alarm: !passes,
          values: [n(column.lambdaZ(x), 3), n(u61, 3), n(u62, 3), passes ? t.pass : t.fail],
        };
      }
      case 'girder':
        return {
          state: x <= girder.lp() ? 'plastic' : x <= girder.lr() ? 'inelastic' : 'elastic',
          alarm: x > girder.lp() && x <= girder.lr(),
          values: [`${n(girder.lp(), 1)} mm`, `${n(girder.lr(), 1)} mm`, `${n(girder.printed(x), 1)} MPa`, `${n(girder.fixed(x), 1)} MPa`],
        };
    }
  });

  function choose(id: ScenarioId) {
    scenarioId = id;
    value = scenario(id).initial;
  }
</script>

<div class="ce" data-scenario={s.id} data-group={group.id}>
  <div class="ce-tabs" role="group" aria-label={t.choose}>
    {#each GROUPS as option (option.id)}
      <button type="button" class="ce-tab" data-group-tab={option.id} aria-pressed={option.id === group.id} onclick={() => choose(option.scenarios[0])}>{t.groups[option.id]}</button>
    {/each}
  </div>

  {#if group.scenarios.length > 1}
    <div class="ce-variants" role="group" aria-label={t.variant}>
      {#each group.scenarios as id (id)}
        <button type="button" class="ce-variant" data-variant={id} aria-pressed={id === s.id} onclick={() => choose(id)}>{t.scenarios[id].variant}</button>
      {/each}
    </div>
  {/if}

  <div class="ce-head">
    <h3>{c.title}</h3>
    <p class="ce-code">{c.code}</p>
  </div>

  <div class="ce-control">
    <label for="ce-x">{c.param}<output for="ce-x" data-testid="ce-x">{n(x, s.xDigits)}</output></label>
    <input id="ce-x" type="range" min={s.min} max={s.max} step={s.step} value={x} oninput={(event) => (value = Number(event.currentTarget.value))} />
  </div>

  <p class="ce-state" class:ce-alarm={view.alarm} aria-live="polite" data-testid="ce-state">{c.states[view.state]}</p>

  <figure class="ce-figure" bind:clientWidth={width}>
    <svg class="ex-svg" viewBox="0 0 {W} {H}" width={W} height={H} role="img" aria-label={c.title}>
      <ExplorerAxes {box} x={sx} y={sy} {locale} xTicks={ticks(s.min, s.max, s.xStep)} yTicks={ticks(s.yMin, s.yMax, s.yStep)} xLabel={c.xAxis} yLabel={c.yAxis} xDigits={digits(s.xStep)} yDigits={s.yDigits} />
      {#if s.limit !== undefined}
        <line class="ex-line ex-c1 ex-dot" x1={box.left} x2={box.right} y1={sy(s.limit)} y2={sy(s.limit)} />
      {/if}
      {#each marks as mark, i (i)}
        <line class="ex-grid ex-mark" x1={mark.x} x2={mark.x} y1={box.top} y2={box.bottom} />
        <text class="ex-strong" x={mark.x} y={box.top - 8} text-anchor={mark.x > (box.left + box.right) / 2 ? 'end' : 'start'}>{mark.label}</text>
      {/each}
      {#each curves as curve (curve.key)}
        <path class="ex-line {tone(curve.key)}" d={curve.d} />
      {/each}
      <line class="ex-axis" x1={sx(x)} x2={sx(x)} y1={box.top} y2={box.bottom} />
      {#each points as point (point.key)}
        <circle class="{tone(point.key)} ex-fill" cx={sx(x)} cy={point.cy} r="5" />
      {/each}
    </svg>
    <ul class="ex-legend">
      {#each curves as curve (curve.key)}
        <li><svg viewBox="0 0 28 12" aria-hidden="true"><path class="ex-line {tone(curve.key)}" d="M2 6H26" /></svg>{c.series[curve.key]}</li>
      {/each}
    </ul>
  </figure>

  <dl class="ce-readout" aria-live="polite" data-testid="ce-readout">
    {#each c.readouts as label, i (label)}
      <div><dt>{label}</dt><dd>{view.values[i]}</dd></div>
    {/each}
  </dl>

  <p class="ce-note">{c.note}</p>
  <div class="ce-theorem">
    <span>{t.theorem}</span>
    <ul>
      {#each s.theorems as theorem (theorem.name)}
        <li><a href={leanUrl(theorem)} rel="noreferrer" target="_blank" lang="en" data-kind="lean"><code>{theorem.name}</code> ↗</a></li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .ce {
    display: grid;
    gap: 1rem;
    min-width: 0;
    padding-top: 1.25rem;
    border-top: 1px solid var(--card-hair);
  }
  .ce-tabs,
  .ce-variants {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .ce-tab,
  .ce-variant {
    min-height: 44px;
    min-width: 44px;
    padding: 0.4rem 0.85rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: transparent;
    color: var(--fg);
    font: 500 0.88rem/1.3 var(--lp-sans);
    text-align: start;
    cursor: pointer;
  }
  .ce-variant {
    border-radius: 4px;
    font-family: var(--lp-mono);
    font-size: 0.82rem;
  }
  .ce-tab[aria-pressed='true'],
  .ce-variant[aria-pressed='true'] {
    border-color: var(--lp-accent);
    color: var(--accent-text);
    font-weight: 600;
  }
  .ce-tab:focus-visible,
  .ce-variant:focus-visible,
  input[type='range']:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .ce-head h3 {
    margin: 0 0 0.3rem;
    font-size: 1.1rem;
    color: var(--fg);
  }
  .ce-code {
    margin: 0;
    color: var(--fg-2);
    font: 0.82rem/1.5 var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .ce-control {
    display: grid;
    gap: 0.25rem;
    max-width: 36rem;
  }
  .ce-control label {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    color: var(--fg);
    font-weight: 600;
    font-size: 0.92rem;
  }
  .ce-control output {
    font: 600 0.92rem var(--lp-mono);
    color: var(--accent-text);
  }
  input[type='range'] {
    width: 100%;
    height: 44px;
    margin: 0;
    background: transparent;
    appearance: none;
    -webkit-appearance: none;
    cursor: pointer;
  }
  input[type='range']::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    background: var(--card-hair);
  }
  input[type='range']::-moz-range-track {
    height: 4px;
    border-radius: 2px;
    background: var(--card-hair);
  }
  input[type='range']::-webkit-slider-thumb {
    width: 44px;
    height: 44px;
    margin-top: -20px;
    border: 0;
    border-radius: 50%;
    background: radial-gradient(circle, var(--lp-accent) 0 9px, var(--st-surface) 10px 12px, transparent 13px);
    -webkit-appearance: none;
    appearance: none;
  }
  input[type='range']::-moz-range-thumb {
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 50%;
    background: radial-gradient(circle, var(--lp-accent) 0 9px, var(--st-surface) 10px 12px, transparent 13px);
  }
  .ce-state {
    justify-self: start;
    margin: 0;
    padding-left: 0.6rem;
    border-left: 3px solid var(--ok);
    color: var(--fg);
    font: 600 0.92rem/1.4 var(--lp-sans);
  }
  .ce-state.ce-alarm {
    border-left-color: var(--lp-accent);
    color: var(--accent-text);
  }
  .ce-figure {
    margin: 0;
    min-width: 0;
  }
  .ce-figure svg.ex-svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
    font: 12px var(--lp-sans);
  }
  .ce :global(.ex-svg text) {
    fill: var(--fg-2);
  }
  .ce :global(.ex-svg .ex-strong) {
    fill: var(--fg);
    font-weight: 600;
  }
  .ce :global(.ex-axis) {
    stroke: var(--fg-2);
    stroke-width: 1;
    fill: none;
  }
  .ce :global(.ex-grid) {
    stroke: var(--card-hair);
    stroke-width: 1;
    fill: none;
  }
  .ex-mark {
    stroke: var(--fg-2);
    stroke-dasharray: 3 3;
  }
  .ex-line {
    fill: none;
    stroke-width: 2.25;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .ex-dash {
    stroke-dasharray: 6 4;
  }
  .ex-dot {
    stroke-dasharray: 2 3;
  }
  .ex-c1 {
    stroke: var(--lp-accent);
    color: var(--lp-accent);
  }
  .ex-c2 {
    stroke: var(--rs-warn-text);
    color: var(--rs-warn-text);
  }
  .ex-c3 {
    stroke: var(--ok);
    color: var(--ok);
  }
  .ex-c4 {
    stroke: var(--fg-2);
    color: var(--fg-2);
  }
  .ex-fill {
    fill: currentColor;
    stroke: var(--st-surface);
    stroke-width: 1.5;
    stroke-dasharray: none;
  }
  .ex-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin: 0.4rem 0 0;
    padding: 0;
    list-style: none;
    color: var(--fg-2);
    font-size: 0.85rem;
  }
  .ex-legend li {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .ex-legend svg {
    flex: none;
    width: 1.75rem;
    height: 0.75rem;
  }
  .ce-readout {
    display: grid;
    gap: 0.5rem 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
    margin: 0;
  }
  .ce-readout div {
    display: grid;
    gap: 0.15rem;
    padding-left: 0.6rem;
    border-left: 3px solid var(--card-hair);
  }
  .ce-readout dt {
    color: var(--fg-2);
    font-size: 0.82rem;
  }
  .ce-readout dd {
    margin: 0;
    color: var(--fg);
    font: 600 1rem var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .ce-note {
    margin: 0;
    color: var(--fg-2);
    font-size: 0.88rem;
    line-height: 1.5;
    max-width: 46rem;
  }
  .ce-theorem {
    display: grid;
    gap: 0.1rem;
    font-size: 0.85rem;
    color: var(--fg-2);
  }
  .ce-theorem ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ce-theorem a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    max-width: 100%;
    overflow-wrap: anywhere;
    color: var(--fg);
  }
  .ce-theorem code {
    font: 0.82rem var(--lp-mono);
    overflow-wrap: anywhere;
  }
</style>
