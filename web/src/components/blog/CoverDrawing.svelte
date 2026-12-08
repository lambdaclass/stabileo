<script lang="ts">
  import type { CoverMotif } from '../../lib/blog/cover';

  let { motif, seed }: { motif: CoverMotif; seed: number } = $props();

  const W = 320;
  const H = 200;
  const pick = (n: number, from: number, to: number) => from + (Math.floor(seed / n) % (to - from + 1));

  const frame = $derived.by(() => {
    const bays = pick(1, 2, 4);
    const storeys = pick(7, 2, 3);
    const span = 200 / bays;
    const storey = 120 / storeys;
    const x0 = (W - span * bays) / 2;
    const y0 = 168;
    const xs = Array.from({ length: bays + 1 }, (_, i) => x0 + i * span);
    const ys = Array.from({ length: storeys + 1 }, (_, j) => y0 - j * storey);
    const sway = (y: number) => 22 * Math.pow((y0 - y) / (y0 - ys[storeys]), 1.4);
    const deformed = xs.map((x) => ys.map((y) => `${x + sway(y)},${y}`).join(' '));
    const beams = ys.slice(1).map((y) => `${xs[0] + sway(y)},${y} ${xs[bays] + sway(y)},${y}`);
    return { xs, ys, deformed, beams, top: ys[storeys] };
  });

  const beam = $derived.by(() => {
    const spans = pick(1, 2, 4);
    const L = 240 / spans;
    const x0 = 40;
    const y = 112;
    const xs = Array.from({ length: spans + 1 }, (_, i) => x0 + i * L);
    const pts: string[] = [];
    for (let i = 0; i < spans; i++) {
      for (let k = 0; k <= 16; k++) {
        const t = k / 16;
        const end = (i === 0 ? 0 : -1) * (1 - t) + (i === spans - 1 ? 0 : -1) * t;
        const m = 4 * t * (1 - t) + 0.55 * end;
        pts.push(`${xs[i] + t * L},${y + 46 * m}`);
      }
    }
    return { xs, y, diagram: `${x0},${y} ${pts.join(' ')} ${xs[spans]},${y}`, arrows: Array.from({ length: 13 }, (_, i) => x0 + (i * 240) / 12) };
  });

  const section = $derived.by(() => {
    const bottom = pick(1, 3, 5);
    return { bottom: Array.from({ length: bottom }, (_, i) => 108 + (i * 64) / (bottom - 1)) };
  });

  const plan = $derived.by(() => {
    const nx = pick(1, 4, 5);
    const ny = pick(5, 3, 4);
    const xs = Array.from({ length: nx }, (_, i) => 46 + (i * 228) / (nx - 1));
    const ys = Array.from({ length: ny }, (_, j) => 34 + (j * 132) / (ny - 1));
    return { xs, ys };
  });

  const modes = $derived.by(() =>
    [
      [1.8751, 0.7341],
      [4.6941, 1.0185],
      [7.8548, 0.9992],
    ].map(([beta, sigma], i) => {
      const s = Array.from({ length: 33 }, (_, k) => k / 32);
      const phi = s.map((t) => {
        const z = beta * t;
        return Math.cosh(z) - Math.cos(z) - sigma * (Math.sinh(z) - Math.sin(z));
      });
      const max = Math.max(...phi.map(Math.abs));
      const side = i % 2 === 0 ? 1 : -1;
      return s.map((t, k) => `${160 + side * 44 * (phi[k] / max)},${176 - t * 150}`).join(' ');
    }),
  );
</script>

<svg class="cover-drawing" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <pattern id="cover-grid-{seed}" width="16" height="16" patternUnits="userSpaceOnUse">
      <path d="M16 0H0V16" fill="none" class="cd-grid" />
    </pattern>
  </defs>
  <rect width={W} height={H} fill="url(#cover-grid-{seed})" />

  {#if motif === 'frame'}
    {#each frame.xs as x}
      <line x1={x} y1={frame.ys[0]} x2={x} y2={frame.top} class="cd-member" />
      <path d="M{x - 9} {frame.ys[0]}h18" class="cd-member" />
      {#each [0, 1, 2, 3] as h}<line x1={x - 9 + h * 6} y1={frame.ys[0] + 1} x2={x - 13 + h * 6} y2={frame.ys[0] + 7} class="cd-thin" />{/each}
    {/each}
    {#each frame.ys.slice(1) as y}<line x1={frame.xs[0]} y1={y} x2={frame.xs[frame.xs.length - 1]} y2={y} class="cd-member" />{/each}
    {#each frame.deformed as d}<polyline points={d} class="cd-accent cd-dash" />{/each}
    {#each frame.beams as d}<polyline points={d} class="cd-accent cd-dash" />{/each}
    <path d="M{frame.xs[0] - 40} {frame.top}h30m-7 -5l7 5l-7 5" class="cd-load" />
  {:else if motif === 'beam'}
    {#each beam.arrows as x}<path d="M{x} {beam.y - 34}v24m-3 -5l3 5l3 -5" class="cd-thin" />{/each}
    <line x1={beam.xs[0]} y1={beam.y - 34} x2={beam.xs[beam.xs.length - 1]} y2={beam.y - 34} class="cd-thin" />
    <polygon points={beam.diagram} class="cd-fill" />
    <polyline points={beam.diagram} class="cd-accent" />
    <line x1={beam.xs[0]} y1={beam.y} x2={beam.xs[beam.xs.length - 1]} y2={beam.y} class="cd-member" />
    {#each beam.xs as x}<path d="M{x} {beam.y}l-7 11h14z" class="cd-member cd-support" />{/each}
  {:else if motif === 'section'}
    <rect x="96" y="28" width="88" height="150" class="cd-member cd-body" />
    <rect x="104" y="36" width="72" height="134" rx="4" class="cd-thin" />
    {#each [112, 168] as x}<circle cx={x} cy="44" r="3.5" class="cd-bar" />{/each}
    {#each section.bottom as x}<circle cx={x} cy="161" r="5" class="cd-bar" />{/each}
    <line x1="80" y1="78" x2="300" y2="78" class="cd-thin cd-dash" />
    <path d="M214 28v150M214 28h40l-40 50zM214 178h52v-22h-52" class="cd-accent" />
    <path d="M214 28h40l-40 50z" class="cd-fill" />
  {:else if motif === 'plan'}
    <path d="M30 20h260v160h-260z M120 20v70h-50 M200 180v-56h90 M30 112h56" class="cd-thin cd-dash" />
    {#each plan.ys as y}<line x1={plan.xs[0]} y1={y} x2={plan.xs[plan.xs.length - 1]} y2={y} class="cd-accent" />{/each}
    {#each plan.xs as x}<line x1={x} y1={plan.ys[0]} x2={x} y2={plan.ys[plan.ys.length - 1]} class="cd-accent" />{/each}
    {#each plan.xs as x}{#each plan.ys as y}<rect x={x - 5} y={y - 5} width="10" height="10" class="cd-column" />{/each}{/each}
  {:else}
    <line x1="160" y1="176" x2="160" y2="26" class="cd-member" />
    <path d="M136 176h48" class="cd-member" />
    {#each [0, 1, 2, 3, 4, 5, 6] as h}<line x1={138 + h * 7} y1="177" x2={133 + h * 7} y2="185" class="cd-thin" />{/each}
    {#each modes as d, i}<polyline points={d} class="cd-accent" style:opacity={1 - i * 0.28} />{/each}
  {/if}
</svg>

<style>
  .cover-drawing {
    display: block;
    width: 100%;
    height: 100%;
    background: var(--card);
    color: var(--fg);
  }
  .cd-grid {
    stroke: var(--card-hair);
    stroke-width: 0.6;
  }
  .cd-member {
    fill: none;
    stroke: currentColor;
    stroke-opacity: 0.75;
    stroke-width: 2.2;
    stroke-linejoin: round;
  }
  .cd-body {
    fill: currentColor;
    fill-opacity: 0.05;
  }
  .cd-support {
    fill: var(--card);
  }
  .cd-thin {
    fill: none;
    stroke: currentColor;
    stroke-opacity: 0.4;
    stroke-width: 1.2;
  }
  .cd-accent {
    fill: none;
    stroke: var(--accent-text);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .cd-dash {
    stroke-dasharray: 5 4;
  }
  .cd-fill {
    fill: var(--accent-text);
    fill-opacity: 0.16;
    stroke: none;
  }
  .cd-load {
    fill: none;
    stroke: var(--accent-text);
    stroke-width: 2.4;
  }
  .cd-bar {
    fill: currentColor;
    fill-opacity: 0.8;
  }
  .cd-column {
    fill: currentColor;
    fill-opacity: 0.85;
  }
</style>
