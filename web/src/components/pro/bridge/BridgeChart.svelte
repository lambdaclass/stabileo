<script module lang="ts">
  export interface Series { label: string; ys: Array<number | null>; tone: 'a' | 'b' | 'c' | 'd'; dashed?: boolean }
  export interface Limit { label: string; y: number; tone: 'bad' | 'warn' | 'note' }
</script>

<script lang="ts">
  /**
   * A diagram along the bridge: series of values at stations, limit lines across, the supports
   * marked, and a readout of every series at the station under the pointer.
   */

  let { title, unit, xs, series, limits = [], marks = [], testid }: {
    title: string; unit: string; xs: number[]; series: Series[]; limits?: Limit[]; marks?: number[]; testid?: string;
  } = $props();

  const W = 600, H = 130, L = 46, R = 8, T = 8, B = 18;
  const box = $derived.by(() => {
    const ys = [...series.flatMap((s) => s.ys.filter((v): v is number => v !== null && Number.isFinite(v))), ...limits.map((l) => l.y), 0];
    let lo = Math.min(...ys), hi = Math.max(...ys);
    if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
    const pad = (hi - lo) * 0.08;
    lo -= pad; hi += pad;
    const x0 = Math.min(...xs), x1 = Math.max(...xs, x0 + 1e-9);
    const X = (x: number) => L + ((x - x0) / (x1 - x0)) * (W - L - R);
    const Y = (y: number) => T + ((hi - y) / (hi - lo)) * (H - T - B);
    return { lo, hi, x0, x1, X, Y };
  });
  const paths = $derived(series.map((s) => {
    let d = '', pen = false;
    s.ys.forEach((y, i) => {
      if (y === null || !Number.isFinite(y)) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${box.X(xs[i]!).toFixed(1)},${box.Y(y).toFixed(1)}`;
      pen = true;
    });
    return { ...s, d };
  }));
  const ticks = $derived.by(() => {
    const span = box.hi - box.lo, step = 10 ** Math.floor(Math.log10(span / 3));
    const k = [1, 2, 5, 10].find((m) => span / (m * step) <= 5) ?? 10;
    const out: number[] = [];
    for (let v = Math.ceil(box.lo / (k * step)) * k * step; v <= box.hi; v += k * step) out.push(Math.abs(v) < 1e-12 ? 0 : v);
    return out;
  });
  let hover = $state<number | null>(null);
  function move(e: PointerEvent & { currentTarget: SVGSVGElement }) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    xs.forEach((v, i) => { if (Math.abs(box.X(v) - x) < Math.abs(box.X(xs[best]!) - x)) best = i; });
    hover = best;
  }
  const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
</script>

<figure class="bc" data-testid={testid}>
  <figcaption>
    <span class="bc-title">{title} <span class="bc-unit">({unit})</span></span>
    <span class="bc-legend">
      {#each series as s (s.label)}<span class="bc-key tone-{s.tone}" class:dashed={s.dashed}>{s.label}</span>{/each}
      {#each limits as l (l.label)}<span class="bc-key lim-{l.tone}">{l.label}</span>{/each}
    </span>
  </figcaption>
  <svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" onpointermove={move} onpointerleave={() => (hover = null)} role="img" aria-label={title}>
    {#each ticks as v (v)}
      <line x1={L} x2={W - R} y1={box.Y(v)} y2={box.Y(v)} class="bc-grid" class:zero={v === 0} />
      <text x={L - 4} y={box.Y(v) + 3} class="bc-tick">{fmt(v)}</text>
    {/each}
    {#each marks as m (m)}<line x1={box.X(m)} x2={box.X(m)} y1={T} y2={H - B} class="bc-mark" />{/each}
    {#each limits as l (l.label)}<line x1={L} x2={W - R} y1={box.Y(l.y)} y2={box.Y(l.y)} class="bc-lim lim-{l.tone}" />{/each}
    {#each paths as p (p.label)}<path d={p.d} class="bc-line tone-{p.tone}" class:dashed={p.dashed} />{/each}
    <text x={L} y={H - 4} class="bc-tick start">{box.x0.toFixed(1)} m</text>
    <text x={W - R} y={H - 4} class="bc-tick">{box.x1.toFixed(1)} m</text>
    {#if hover !== null}<line x1={box.X(xs[hover]!)} x2={box.X(xs[hover]!)} y1={T} y2={H - B} class="bc-hover" />{/if}
  </svg>
  {#if hover !== null}
    <div class="bc-read">
      <span>{xs[hover]!.toFixed(2)} m</span>
      {#each series as s (s.label)}{#if s.ys[hover] !== null && s.ys[hover] !== undefined}<span class="tone-{s.tone}">{s.label}: {fmt(s.ys[hover]!)}</span>{/if}{/each}
    </div>
  {/if}
</figure>

<style>
  .bc { margin: 0 0 6px; min-width: 0; }
  figcaption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px; font-size: 0.66rem; color: var(--st-text-2); }
  .bc-title { font-weight: 600; color: var(--st-text); }
  .bc-unit { font-weight: 400; color: var(--st-text-3); }
  .bc-legend { display: flex; flex-wrap: wrap; gap: 8px; }
  .bc-key::before { content: ''; display: inline-block; width: 12px; height: 2px; margin-right: 3px; vertical-align: middle; background: currentColor; }
  svg { width: 100%; height: 130px; display: block; background: var(--st-surface-2); border-radius: var(--st-radius); }
  .bc-grid { stroke: var(--st-hair); stroke-width: 0.6; }
  .bc-grid.zero { stroke: var(--st-text-3); stroke-width: 0.9; }
  .bc-tick { font-size: 8px; fill: var(--st-text-3); text-anchor: end; }
  .bc-tick.start { text-anchor: start; }
  .bc-mark { stroke: var(--st-hair-strong); stroke-dasharray: 2 3; }
  .bc-line { fill: none; stroke-width: 1.6; vector-effect: non-scaling-stroke; }
  .bc-line.dashed { stroke-dasharray: 5 3; }
  .bc-lim { stroke-width: 1; stroke-dasharray: 6 3; vector-effect: non-scaling-stroke; }
  .bc-hover { stroke: var(--st-text-3); stroke-width: 0.6; }
  .tone-a { color: var(--st-blue); stroke: var(--st-blue); }
  .tone-b { color: var(--st-vermillion); stroke: var(--st-vermillion); }
  .tone-c { color: var(--st-green); stroke: var(--st-green); }
  .tone-d { color: var(--st-text-2); stroke: var(--st-text-2); }
  .lim-bad { color: var(--st-danger); stroke: var(--st-danger); }
  .lim-warn { color: var(--st-amber); stroke: var(--st-amber); }
  .lim-note { color: var(--st-text-3); stroke: var(--st-text-3); }
  .bc-read { display: flex; flex-wrap: wrap; gap: 8px; font-size: 0.64rem; font-family: var(--st-mono); color: var(--st-text-2); }
</style>
