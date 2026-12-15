<script lang="ts">
  /**
   * A dimension between two points of a drawing: extension lines, the dimension line `off` away
   * (to the left of the direction from the first point to the second), ticks and its value,
   * after the name of the field it measures when there is room for both. It lights up while that
   * field is hovered or edited.
   */
  import { bridgeUi } from '../../../lib/store/bridge.svelte';

  let { x1, y1, x2, y2, label, name, off = 8, dim, size = 7 }: {
    x1: number; y1: number; x2: number; y2: number; label: string; name?: string; off?: number; dim?: string; size?: number;
  } = $props();

  const g = $derived.by(() => {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const a = { x: x1 + nx * off, y: y1 + ny * off }, b = { x: x2 + nx * off, y: y2 + ny * off };
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (ang >= 90) ang -= 180;
    if (ang < -90) ang += 180;
    const away = (off > 0 ? 1 : -1) * (size * 0.55 + 1), tx = (a.x + b.x) / 2 + nx * away, ty = (a.y + b.y) / 2 + ny * away;
    const tick = 2.2, ux = dx / len, uy = dy / len;
    return {
      a, b, ang, tx, ty, len,
      ext: [[x1 + nx * Math.sign(off) * 1.5, y1 + ny * Math.sign(off) * 1.5, a.x + nx * Math.sign(off) * 2, a.y + ny * Math.sign(off) * 2], [x2 + nx * Math.sign(off) * 1.5, y2 + ny * Math.sign(off) * 1.5, b.x + nx * Math.sign(off) * 2, b.y + ny * Math.sign(off) * 2]],
      ticks: [a, b].map((p) => `M${p.x - (ux + nx) * tick},${p.y - (uy + ny) * tick} L${p.x + (ux + nx) * tick},${p.y + (uy + ny) * tick}`).join(' '),
    };
  });
  const hot = $derived(!!dim && bridgeUi.hot === dim);
  const text = $derived(name && (name.length + label.length + 1) * size * 0.58 < g.len - 4 ? `${name} ${label}` : label);
</script>

{#if g.len > 0.5}
  <g class="bdim" class:hot data-dim={dim}>
    {#if off !== 0}{#each g.ext as e, i (i)}<line x1={e[0]} y1={e[1]} x2={e[2]} y2={e[3]} class="bdim-ext" />{/each}{/if}
    <line x1={g.a.x} y1={g.a.y} x2={g.b.x} y2={g.b.y} class="bdim-line" />
    <path d={g.ticks} class="bdim-tick" />
    <text x={g.tx} y={g.ty} transform="rotate({g.ang} {g.tx} {g.ty})" style:font-size="{size}px" class="bdim-text" dominant-baseline="middle">{text}</text>
  </g>
{/if}

<style>
  .bdim-ext { stroke: var(--st-text-3); stroke-width: 0.4; }
  .bdim-line { stroke: var(--st-text-3); stroke-width: 0.6; }
  .bdim-tick { stroke: var(--st-text-2); stroke-width: 0.8; }
  .bdim-text { fill: var(--st-text-2); text-anchor: middle; font-family: var(--st-mono); }
  .bdim.hot .bdim-line, .bdim.hot .bdim-ext, .bdim.hot .bdim-tick { stroke: var(--st-accent); stroke-width: 1; }
  .bdim.hot .bdim-text { fill: var(--st-accent); font-weight: 600; }
</style>
