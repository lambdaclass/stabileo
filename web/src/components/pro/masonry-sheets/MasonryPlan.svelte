<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { heldStatus } from '../../../lib/store/combination-gaps.svelte';
  import type { MasonryDesign } from '../../../lib/masonry-sheets/design';
  import { masonryPlan } from '../../../lib/masonry-sheets/plan';

  let { designs, selected, onpick }: { designs: readonly MasonryDesign[]; selected: string | null; onpick: (key: string) => void } = $props();
  const plan = $derived(masonryPlan(designs.map((d) => d.wall), 340, 260));
  const status = $derived(new Map(designs.map((d) => [d.wall.key, d.status === 'fail' ? 'fail' : d.status === 'ok' || d.status === 'nearLimit' ? 'ok' : 'none'])));
  const pts = (ps: ReadonlyArray<[number, number]>) => ps.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
</script>

{#if plan}
  <svg viewBox="0 0 {plan.width} {plan.height}" role="group" aria-label={t('rcSheets.slabView.plan')} data-testid="masonry-plan">
    {#each plan.walls as w (w.key)}
      {@const st = status.get(w.key) ?? 'none'}
      <g class="w {heldStatus(st)}" class:on={selected === w.key} role="button" tabindex="0" aria-label="{w.name} · {t(`rcSheets.status.${heldStatus(st)}`)}" aria-pressed={selected === w.key}
        onclick={() => onpick(w.key)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onpick(w.key); } }} data-testid="masonry-plan-wall" data-key={w.key} data-status={heldStatus(st)}>
        <polygon points={pts(w.outline)} class="hit" /><polygon points={pts(w.outline)} class="face" />
        {#each w.ties as c, i (i)}<polygon points={pts(c)} class="tie" />{/each}
        <text x={w.label.x} y={w.label.y} transform="rotate({w.label.angle} {w.label.x} {w.label.y})">{w.name}</text>
      </g>
    {/each}
  </svg>
{/if}

<style>
  svg { width: 100%; max-width: 340px; height: auto; display: block; border: 1px solid var(--st-hair); border-radius: 6px; background: var(--st-surface); }
  .w { cursor: pointer; outline: none; color: var(--st-text-3); }
  .w.ok { color: var(--st-ok); }
  .w.held { color: var(--st-warn); }
  .w.fail { color: var(--st-danger); }
  .hit { fill: transparent; stroke: transparent; stroke-width: 14; }
  .face { fill: color-mix(in srgb, currentColor 28%, var(--st-surface)); stroke: currentColor; stroke-width: 1; }
  .tie { fill: var(--st-text-2); }
  .on .face, .w:focus-visible .face { stroke: var(--st-info); stroke-width: 3; }
  text { font-family: var(--st-mono); font-size: 11px; fill: var(--st-text); text-anchor: middle; dominant-baseline: central; }
</style>
