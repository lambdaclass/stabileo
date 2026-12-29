<script lang="ts">
  import type { SectionDrawing } from '../../../../lib/rc-sheets/drawing';
  import { dimensionPath } from '../kit/draw';
  import { clamp } from '../kit/frame';
  import Handle from '../kit/Handle.svelte';
  import { fixed } from '../kit/units';
  import { tc } from '../kit/i18n';

  type Size = readonly [min: number, max: number, step: number];
  let { b, h, drawing, width, height, limits, notes = [], squeezed = null, onset, onhold, onrest }: {
    b: number; h: number; drawing: SectionDrawing | null; width: number; height: number; limits: { b: Size; h: Size };
    /** Text beside a height of the section, m from its bottom. */
    notes?: readonly { at: number; text: string }[];
    /** The face in compression, tinted. */
    squeezed?: 'top' | 'bottom' | null;
    onset: (patch: { b?: number; h?: number }) => void; onhold: () => void; onrest: () => void;
  } = $props();

  const PAD = { side: 46, top: 26, bottom: 40 };
  const WIDE = [0.2, 0.3, 0.4, 0.55, 0.75, 1.1], DEEP = [0.35, 0.45, 0.6, 0.8, 1, 1.35];
  const around = (v: number, sizes: readonly number[]) => sizes.find((x) => x >= v * 1.1) ?? sizes[sizes.length - 1]!;
  const noted = $derived(notes.length ? 78 : 0);
  const fits = $derived(Math.min((width - PAD.side - Math.max(PAD.side, noted)) / around(b, WIDE), (height - PAD.top - PAD.bottom) / around(h, DEEP)));
  let held = $state<number | null>(null);
  const k = $derived(held ?? fits);
  const cx = $derived(PAD.side + (width - PAD.side - Math.max(PAD.side, noted)) / 2);
  const base = $derived(height - PAD.bottom);
  const X = $derived((m: number) => cx + (m - b / 2) * k);
  const Y = $derived((m: number) => base - m * k);
  const line = $derived((pts: readonly (readonly [number, number])[]) => pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' '));
  const wire = $derived(Math.max(1.4, ((drawing?.tieDia ?? 8) / 1000) * k));
  const inset = $derived(drawing ? drawing.cover + drawing.tieDia / 2000 : 0);
  const cm = (m: number) => `${fixed(m * 100, 0)} cm`;

  const round = (v: number, [min, max]: Size, step: number, most: number) => Number(clamp(Math.round(v / step) * step, min, Math.min(max, Math.max(min, most))).toFixed(3));
  const wide = (v: number, step = 0.05) => onset({ b: round(v, limits.b, step, (width - 30) / k) });
  const deep = (v: number, step = 0.05) => onset({ h: round(v, limits.h, step, (base - 14) / k) });
  const start = () => { held = fits; onhold(); };
  const end = () => { held = null; onrest(); };
</script>

<svg class="stage" viewBox="0 0 {width} {height}" {width} {height} role="group" aria-label={tc('drawing.section')} data-testid="rc-section">
  <rect class="concrete" x={X(0)} y={Y(h)} width={b * k} height={h * k} />
  {#if squeezed}<rect class="squeezed" x={X(0)} y={squeezed === 'top' ? Y(h) : Y(h * 0.18)} width={b * k} height={h * 0.18 * k} />{/if}
  {#if drawing}
    {#if drawing.hoop}
      <polyline class="tie" points={line(drawing.hoop.pts)} style:stroke-width={wire} />
    {:else}
      <rect class="tie" x={X(inset)} y={Y(h - inset)} width={Math.max(0, (b - 2 * inset) * k)} height={Math.max(0, (h - 2 * inset) * k)} rx="4" style:stroke-width={wire} />
    {/if}
    {#each drawing.ties as t}<line class="tie" x1={X(t.x1)} y1={Y(t.y1)} x2={X(t.x2)} y2={Y(t.y2)} style:stroke-width={wire} />{/each}
    {#each drawing.crossties ?? [] as c}<polyline class="tie" points={line(c.pts)} style:stroke-width={wire} />{/each}
    {#each drawing.bars.filter((bar) => bar.y > 0 && bar.y < h) as bar}<circle class="bar" cx={X(bar.x)} cy={Y(bar.y)} r={Math.max(3, (bar.dia / 2000) * k)} />{/each}
  {/if}
  {#each notes as note}
    <path class="lead" d="M{X(b) - inset * k} {Y(note.at)}H{X(b) + 12}" />
    <text x={X(b) + 16} y={Y(note.at) + 4} class="strong">{note.text}</text>
  {/each}
  <path class="dimension" d={dimensionPath(X(0), base + 14, X(b), base + 14)} />
  <text x={cx} y={base + 31} text-anchor="middle" class="strong" data-testid="rc-width">{cm(b)}</text>
  <path class="dimension" d={dimensionPath(X(0) - 14, base, X(0) - 14, Y(h))} />
  <text x={X(0) - 20} y={(base + Y(h)) / 2 + 4} text-anchor="end" class="strong" data-testid="rc-depth">{cm(h)}</text>
  <Handle x={cx} y={Y(h)} axis="y" label={tc('depth')} value={h} min={limits.h[0]} max={limits.h[1]} valuetext={cm(h)} testid="depth-handle"
    {start} {end} move={(at) => deep((base - at.y) / k)} nudge={(dx, dz, large) => deep(h + (dz || dx) * (large ? 0.05 : 0.01), 0.01)} />
  <Handle x={X(b)} y={Y(h * 0.62)} axis="x" label={tc('width')} value={b} min={limits.b[0]} max={limits.b[1]} valuetext={cm(b)} testid="width-handle"
    {start} {end} move={(at) => wide((2 * (at.x - cx)) / k)} nudge={(dx, dz, large) => wide(b + (dx || dz) * (large ? 0.05 : 0.01), 0.01)} />
</svg>

<style>
  .concrete { fill: color-mix(in srgb, var(--fg-2) 24%, transparent); stroke: var(--fg-2); stroke-width: 1.5; }
  .squeezed { fill: color-mix(in srgb, var(--dev) 26%, transparent); }
  .tie { fill: none; stroke: var(--st-ok); stroke-linejoin: round; stroke-linecap: round; }
  .bar { fill: var(--st-tension); stroke: var(--stage-bg); stroke-width: 1; }
  .lead { stroke: var(--fg-2); stroke-width: 1; fill: none; opacity: .7; }
</style>
