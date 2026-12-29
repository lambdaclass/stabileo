<script lang="ts">
  import { mass } from '../kit/units';
  import { SHAPES, shapeGeometry, type ShapeId } from './shapes';
  import type { Found } from './search';
  import { ts } from '../kit/i18n';

  let { value, drawn, found, onpick }: { value: ShapeId; drawn: boolean; found: Found | null; onpick: (shape: ShapeId) => void } = $props();
  const W = 74, H = 30;

  const picture = (shape: ShapeId) => {
    const deep = shape === 'gable' || shape === 'fink' || shape === 'bowstring' || shape === 'cantilever' ? 22 : 16;
    const g = shapeGeometry(shape, W - 6, deep, shape === 'cantilever' || shape === 'warren' ? 4 : 6);
    return g.bars.map(b => `M${(g.nodes[b.a].x + 3).toFixed(1)} ${(H - 3 - g.nodes[b.a].z).toFixed(1)}L${(g.nodes[b.b].x + 3).toFixed(1)} ${(H - 3 - g.nodes[b.b].z).toFixed(1)}`).join('');
  };
  const pictures = SHAPES.map(shape => ({ shape, d: picture(shape) }));
</script>

<div class="gallery" role="group" aria-label={ts('shape')}>
  {#each pictures as { shape, d } (shape)}
    {@const least = found?.byShape[shape]}
    <button type="button" aria-pressed={!drawn && shape === value} class:best={found?.best?.shape === shape} onclick={() => onpick(shape)} data-testid={`shape-${shape}`}>
      <svg viewBox="0 0 {W} {H}" aria-hidden="true"><path {d} /></svg>
      <span>{ts(`shape.${shape}`)}</span>
      <small>{least ? ts('from', { mass: mass(least.mass) }) : ' '}</small>
    </button>
  {/each}
</div>

<style>
  .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(5.4rem, 1fr)); gap: .4rem; }
  button { display: grid; justify-items: center; align-content: start; gap: .1rem; min-width: 0; padding: .4rem .25rem; border: 1px solid var(--hair); border-radius: 6px; background: var(--card); color: var(--fg-2); font: .8125rem/1.2 var(--st-sans, sans-serif); cursor: pointer; }
  button:hover { color: var(--fg); border-color: var(--fg-2); }
  button[aria-pressed='true'] { color: var(--fg); border-color: var(--lp-accent); background: color-mix(in srgb, var(--lp-accent) 14%, var(--card)); }
  button:focus-visible { outline: 2px solid var(--st-focus, #6fb0ea); outline-offset: 1px; }
  svg { width: 100%; max-width: 74px; }
  path { fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; }
  small { font: .6875rem var(--lp-mono); }
  .best small { color: var(--st-ok); }
</style>
