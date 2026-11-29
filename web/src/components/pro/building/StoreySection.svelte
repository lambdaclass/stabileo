<script lang="ts">
  /**
   * The building in section, beside its storeys' table: one band per storey to scale, the active
   * one in the accent, the groups of equal storeys bracketed, and the ground at the lowest level.
   * A click on a band works on that storey.
   */
  import { t } from '../../../lib/i18n';
  import type { Level } from '../../../lib/model/grid';
  import { masterOf } from '../../../lib/model/similar-storeys';

  let { levels, activeZ, onpick }: { levels: Level[]; activeZ: number | null; onpick: (l: Level) => void } = $props();

  const W = 84, H = 180, PAD = 8;
  const span = $derived.by(() => {
    if (levels.length < 2) return null;
    const lo = levels[0]!.z, hi = levels[levels.length - 1]!.z;
    const k = (H - 2 * PAD) / Math.max(hi - lo, 1e-9);
    return { y: (z: number) => H - PAD - (z - lo) * k };
  });
  /** Runs of storeys that repeat one master: each gets a bracket. */
  const groups = $derived.by(() => {
    const out: Array<{ from: number; to: number }> = [];
    for (let i = 0; i + 1 < levels.length; i++) {
      const m = masterOf(levels, levels[i]!.id);
      const last = out[out.length - 1];
      if (last && masterOf(levels, levels[last.from]!.id) === m && last.to === i) last.to = i + 1;
      else if (levels[i]!.similarTo || levels.some((l) => l.similarTo === levels[i]!.id)) out.push({ from: i, to: i + 1 });
    }
    return out.filter((g) => g.to - g.from > 1);
  });
</script>

{#if span}
  <svg class="ss" viewBox="0 0 {W} {H}" role="img" aria-label={t('building.storeys.section')} data-testid="storey-section">
    <line class="ss-ground" x1="4" y1={span.y(levels[0]!.z)} x2={W - 4} y2={span.y(levels[0]!.z)} />
    {#each levels.slice(0, -1) as l, i (l.id)}
      {@const top = span.y(levels[i + 1]!.z)}
      {@const bot = span.y(l.z)}
      {@const on = activeZ !== null && Math.abs(activeZ - l.z) < 1e-6}
      <g class="ss-band" class:on role="button" tabindex="-1" onclick={() => onpick(l)} onkeydown={(e) => { if (e.key === 'Enter') onpick(l); }} data-testid="storey-band-{l.name}">
        <rect x="22" y={top} width={W - 44} height={Math.max(bot - top, 1)} />
        <text x={W / 2} y={(top + bot) / 2 + 3}>{l.name}</text>
      </g>
    {/each}
    {#each levels as l (l.id)}<line class="ss-level" x1="18" y1={span.y(l.z)} x2={W - 18} y2={span.y(l.z)} />{/each}
    {#each groups as g (g.from)}
      {@const a = span.y(levels[g.to]!.z)}
      {@const b = span.y(levels[g.from]!.z)}
      <path class="ss-group" d="M {W - 16} {a + 2} h 4 V {b - 2} h -4" />
    {/each}
  </svg>
{/if}

<style>
  .ss { width: 84px; height: 180px; flex: none; }
  .ss-ground { stroke: var(--st-text-3); stroke-width: 1.5; stroke-dasharray: 3 2; }
  .ss-level { stroke: var(--st-hair-strong); stroke-width: 1; }
  .ss-band rect { fill: var(--st-surface-2); stroke: none; cursor: pointer; }
  .ss-band:hover rect { fill: var(--st-surface-3); }
  .ss-band.on rect { fill: color-mix(in srgb, var(--st-accent) 30%, transparent); }
  .ss-band text { font-size: 7px; fill: var(--st-text-2); text-anchor: middle; pointer-events: none; }
  .ss-band.on text { fill: var(--st-text); font-weight: 600; }
  .ss-group { fill: none; stroke: var(--st-text-3); stroke-width: 1; }
</style>
