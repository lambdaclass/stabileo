<svelte:options namespace="svg" />

<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { StairLayout } from '../../lib/plan-reading/stairs';
  import type { Pt } from '../../lib/plan-reading/types';

  let { layout, k, px, halo, toView }: { layout: StairLayout; k: number; px: number; halo: number; toView: (p: Pt) => Pt } = $props();

  const poly = (o: Pt[]) => o.map((p) => toView(p).join(',')).join(' ');
  const centre = (o: Pt[]): Pt => { const v = o.map(toView); return [v.reduce((s, p) => s + p[0], 0) / v.length, v.reduce((s, p) => s + p[1], 0) / v.length]; };

  const flights = $derived.by(() => {
    let before = 0;
    return layout.flights.map((f) => {
      const a = toView(f.foot), b = toView(f.head);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const u: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: Pt = [-u[1], u[0]];
      const half = f.width / k / 2;
      const treads = Array.from({ length: f.risers }, (_, i) => {
        const s = f.risers > 1 ? (i / (f.risers - 1)) * L : 0;
        const c: Pt = [a[0] + u[0] * s, a[1] + u[1] * s];
        return { i: before + i + 1, p: [c[0] - n[0] * half, c[1] - n[1] * half] as Pt, q: [c[0] + n[0] * half, c[1] + n[1] * half] as Pt, c };
      });
      before += f.risers;
      const head = 9 * px;
      const tip: Pt = b;
      const wing = (s: number): Pt => [tip[0] - u[0] * head + n[0] * head * 0.5 * s, tip[1] - u[1] * head + n[1] * head * 0.5 * s];
      return { a, b, treads, arrow: `M${a[0]} ${a[1]}L${tip[0]} ${tip[1]}M${wing(1).join(' ')}L${tip[0]} ${tip[1]}L${wing(-1).join(' ')}` };
    });
  });
  const first = $derived(flights[0]);
  const last = $derived(flights[flights.length - 1]);
</script>

<g class="stair-marks" data-testid="plan-stair-marks" data-shape={layout.shape} data-by={layout.by} pointer-events="none">
  {#each layout.landings as l, i (i)}
    {@const c = centre(l)}
    <polygon points={poly(l)} class="landing" stroke-width={1.5 * px} data-testid="plan-stair-landing" />
    <text x={c[0]} y={c[1]} font-size={10 * px} text-anchor="middle" class="tag" stroke-width={halo * px}>{t('planRead.stair.landing')}</text>
  {/each}
  {#each flights as f, i (i)}
    {#each f.treads as tr (tr.i)}
      <line x1={tr.p[0]} y1={tr.p[1]} x2={tr.q[0]} y2={tr.q[1]} class="tread" stroke-width={px} />
    {/each}
    <path d={f.arrow} class="walk" stroke-width={1.6 * px} fill="none" data-testid="plan-stair-flight" />
    {#if f.treads.length}
      {@const lo = f.treads[0]!}{@const hi = f.treads[f.treads.length - 1]!}
      <text x={lo.c[0]} y={lo.c[1] - 3 * px} font-size={8 * px} text-anchor="middle" class="num" stroke-width={halo * px}>{lo.i}</text>
      <text x={hi.c[0]} y={hi.c[1] - 3 * px} font-size={8 * px} text-anchor="middle" class="num" stroke-width={halo * px}>{hi.i}</text>
    {/if}
  {/each}
  {#if first}
    <circle cx={first.a[0]} cy={first.a[1]} r={4 * px} class="start" data-testid="plan-stair-start" />
    <text x={first.a[0]} y={first.a[1] + 13 * px} font-size={9 * px} text-anchor="middle" class="tag" stroke-width={halo * px}>{t('planRead.stair.start')}</text>
  {/if}
  {#if last}
    <circle cx={last.b[0]} cy={last.b[1]} r={4 * px} class="end" stroke-width={1.5 * px} />
    <text x={last.b[0]} y={last.b[1] + 13 * px} font-size={9 * px} text-anchor="middle" class="tag" stroke-width={halo * px}>{t('planRead.stair.arrival')}</text>
  {/if}
</g>

<style>
  .landing { fill: color-mix(in srgb, var(--st-green) 28%, transparent); stroke: var(--st-green); }
  .tread { stroke: var(--st-interactive); stroke-opacity: 0.75; }
  .walk { stroke: var(--st-interactive); stroke-linecap: round; stroke-linejoin: round; }
  .start { fill: var(--st-interactive); }
  .end { fill: var(--st-surface); stroke: var(--st-interactive); }
  .tag { fill: var(--st-text); font-weight: 600; font-family: inherit; paint-order: stroke; stroke: var(--st-surface-2); stroke-linejoin: round; }
  .num { fill: var(--st-text-2); font-family: var(--st-mono); paint-order: stroke; stroke: var(--st-surface-2); stroke-linejoin: round; }
</style>
