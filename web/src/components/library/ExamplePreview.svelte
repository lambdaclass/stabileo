<script lang="ts">
  import { examplePreviews } from '../../lib/examples/previews.svelte';
  import { PREVIEW_W, PREVIEW_H } from '../../lib/examples/preview-geometry';
  import { ROLE_COLOUR } from '../../lib/engine/generators/preview-projection';
  import type { ExamplePreview as PreviewData } from '../../lib/examples/preview-geometry';

  let { id, preview }: { id: string; preview?: PreviewData } = $props();
  const p = $derived(preview ?? examplePreviews.get(id));
  const supports = $derived.by(() => {
    const out: { x: number; y: number; fixed: boolean }[] = [];
    const flat = p?.p ?? [];
    for (let i = 0; i + 2 < flat.length; i += 3) out.push({ x: flat[i], y: flat[i + 1], fixed: flat[i + 2] === 1 });
    return out;
  });
  const nodes = $derived.by(() => {
    const out: [number, number][] = [];
    const flat = p?.n ?? [];
    for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
    return out;
  });
  const springs = $derived.by(() => {
    const out: [number, number][] = [];
    const flat = p?.k ?? [];
    for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
    return out;
  });
  const R = 3.6;
  const dense = $derived(!!p?.z || ((p?.c ?? '') + (p?.b ?? '') + (p?.d ?? '')).split('M').length > 160);
  const tri = (x: number, y: number) => `${x},${y} ${x - R},${y + R * 1.5} ${x + R},${y + R * 1.5}`;
</script>

<svg class="xp" class:dense viewBox="0 0 {PREVIEW_W} {PREVIEW_H}" aria-hidden="true" focusable="false" data-preview={id}>
  {#if p}
    {#if p.s}<path class="xp-shell" class:dense={!!p.z} d={p.s} />{/if}
    {#if p.sx}<path class="xp-shell xp-wall-x" class:dense={!!p.z} d={p.sx} />{/if}
    {#if p.sy}<path class="xp-shell xp-wall-y" class:dense={!!p.z} d={p.sy} />{/if}
    {#if p.o}<path class="xp-outline" d={p.o} />{/if}
    {#if p.z}
      <path class="xp-member xp-band" d={p.z[0]} stroke-opacity="0.5" />
      <path class="xp-member xp-band" d={p.z[1]} stroke-opacity="0.72" />
      <path class="xp-member xp-band" d={p.z[2]} stroke-opacity="0.95" />
    {/if}
    {#if p.d}<path class="xp-member xp-light" d={p.d} stroke={ROLE_COLOUR.diagonal} />{/if}
    {#if p.b}<path class="xp-member" d={p.b} stroke={ROLE_COLOUR.beam} />{/if}
    {#if p.c}<path class="xp-member" d={p.c} stroke={ROLE_COLOUR.column} />{/if}
    {#each nodes as [x, y], i (i)}<circle class="xp-node" cx={x} cy={y} r="1.6" />{/each}
    {#each springs as [x, y], i (i)}<path class="xp-spring" d="M{x - 4} {y}h8M{x - 2.5} {y + 2}h5" />{/each}
    {#each supports as s, i (i)}<polygon class="xp-support" class:fixed={s.fixed} points={tri(s.x, s.y)} />{/each}
  {/if}
</svg>

<style>
  .xp {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 16 / 10;
    background: var(--st-bg);
  }
  .xp-member { fill: none; stroke-width: 1.7; stroke-linecap: round; vector-effect: non-scaling-stroke; }
  .xp-light { stroke-width: 1.1; }
  .dense .xp-member { stroke-width: 1; }
  .dense .xp-light { stroke-width: 0.7; }
  .xp-band { stroke: #a8cdee; }
  .dense .xp-band { stroke-width: 0.6; }
  .xp-shell { fill: rgba(150, 178, 206, 0.16); stroke: none; }
  .xp-shell.dense { fill: rgba(150, 178, 206, 0.1); }
  .xp-wall-x { fill: rgba(150, 178, 206, 0.3); }
  .xp-wall-y { fill: rgba(150, 178, 206, 0.22); }
  .xp-outline { fill: none; stroke: rgba(170, 196, 222, 0.55); stroke-width: 0.8; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .xp-node { fill: var(--st-text); }
  .xp-support { fill: #8fa0b4; }
  .xp-spring { fill: none; stroke: #8fa0b4; stroke-width: 1; vector-effect: non-scaling-stroke; }
  .xp-support.fixed { fill: #cdd8e4; stroke: #46586c; stroke-width: 0.5; }
  :global(:root[data-theme='light']) .xp { background: #eef2f5; }
  :global(:root[data-theme='light']) .xp-member { filter: saturate(1.25) brightness(0.68); }
  :global(:root[data-theme='light']) .xp-band { stroke: #2c4257; filter: none; }
  :global(:root[data-theme='light']) .xp-shell { fill: rgba(44, 66, 87, 0.12); }
  :global(:root[data-theme='light']) .xp-shell.dense { fill: rgba(44, 66, 87, 0.08); }
  :global(:root[data-theme='light']) .xp-wall-x { fill: rgba(44, 66, 87, 0.3); }
  :global(:root[data-theme='light']) .xp-wall-y { fill: rgba(44, 66, 87, 0.2); }
  :global(:root[data-theme='light']) .xp-outline { stroke: rgba(44, 66, 87, 0.5); }
  :global(:root[data-theme='light']) .xp-node { fill: #2f3c48; }
  :global(:root[data-theme='light']) .xp-support { fill: #66737e; }
  :global(:root[data-theme='light']) .xp-spring { stroke: #66737e; }
  :global(:root[data-theme='light']) .xp-support.fixed { fill: #3f4d59; stroke: #eef2f5; }
</style>
