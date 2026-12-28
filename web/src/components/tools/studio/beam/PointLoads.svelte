<script lang="ts">
  import Field from '../kit/Field.svelte';
  import { tb } from '../kit/i18n';
  import { LIMITS, MAX_POINTS, type PointLoad } from './state';

  let { points, length, onset, onrest }: { points: readonly PointLoad[]; length: number; onset: (points: PointLoad[]) => void; onrest: () => void } = $props();
  const [min, max, step] = LIMITS.point;
  function add() {
    const spot = [0.5, 0.25, 0.75, 0.125].map(f => f * length).find(x => points.every(p => Math.abs(p.x - x) > 0.02 * length)) ?? 0.4 * length;
    onset([...points, { x: spot, p: 20 }]); onrest();
  }
</script>

{#each points as p, i}
  <div class="point"><Field label={tb('pointName', { n: i + 1 })} value={p.p} {min} {max} {step} unit="kN" onchange={v => onset(points.map((q, j) => (j === i ? { ...q, p: v } : q)))} {onrest} testid={`field-point-${i}`} />
    <button type="button" class="act" aria-label={tb('remove', { n: i + 1 })} onclick={() => { onset(points.filter((_, j) => j !== i)); onrest(); }}>✕</button></div>
{/each}
{#if points.length < MAX_POINTS}<button type="button" class="act" onclick={add} data-testid="beam-add-point">+ {tb('addPoint')}</button>{/if}

<style>
  .point { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; align-items: center; }
</style>
