<script lang="ts">
  let { history, marker = null, label }: { history: number[]; marker?: number | null; label: string } = $props();
  const W = 320, H = 120, L = 40, B = 20;
  const data = $derived(history);
  const points = $derived.by(() => {
    const out: [number, number][] = [];
    for (let i = 0; i + 1 < data.length; i += 2) if (data[i + 1] > 0 && Number.isFinite(data[i + 1])) out.push([data[i], Math.log10(data[i + 1])]);
    return out;
  });
  const maxIt = $derived(Math.max(10, ...points.map((p) => p[0])));
  const top = 2, bottom = -11;
  const x = (it: number) => L + ((W - L - 6) * it) / maxIt;
  const y = (lg: number) => 4 + ((H - B - 4) * (top - Math.max(bottom, Math.min(top, lg)))) / (top - bottom);
  const path = $derived(points.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(''));
</script>

<figure class="plot">
  <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
    {#each [0, -3, -6, -9] as g (g)}
      <line x1={L} x2={W - 6} y1={y(g)} y2={y(g)} class="grid" />
      <text x={L - 4} y={y(g) + 4} text-anchor="end">1e{g}</text>
    {/each}
    <line x1={L} x2={W - 6} y1={y(-9)} y2={y(-9)} class="tol" />
    <path d={path} class="curve" />
    {#if marker !== null && Number.isFinite(marker)}<line x1={x(Math.min(marker, maxIt))} x2={x(Math.min(marker, maxIt))} y1={4} y2={H - B} class="marker" />{/if}
    <text x={W - 6} y={H - 4} text-anchor="end">{Math.round(maxIt)}</text>
    <text x={L} y={H - 4}>0</text>
  </svg>
  <figcaption>{label}</figcaption>
</figure>

<style>
  .plot { margin: 0.5rem 0; }
  svg { display: block; width: 100%; height: auto; max-height: 10rem; }
  text { font-size: 12px; fill: var(--fg-2); }
  .grid { stroke: var(--hair); stroke-width: 0.5; }
  .tol { stroke: var(--fg-2); stroke-dasharray: 3 3; stroke-width: 0.7; }
  .marker { stroke: var(--fg); stroke-width: 1; opacity: 0.6; }
  .curve { fill: none; stroke: var(--st-accent, #4ea1ff); stroke-width: 1.5; }
  figcaption { font-size: 0.8rem; color: var(--fg-2); }
</style>
