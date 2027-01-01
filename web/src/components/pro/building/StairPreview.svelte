<script lang="ts">
  import { lengthSaid } from '../../../lib/store/display-units.svelte';
  import { heightValue } from '../../../lib/axes/plan-names';
  /** A stair in section, unrolled along its walking line, with its levels at the foot and the head (`stair-section.ts`). */
  import { t } from '../../../lib/i18n';
  import type { CirculationLayout } from '../../../lib/model/building/circulation';
  import { stairSection } from '../../../lib/model/building/stair-section';

  let { layout, zFrom, zTo, testid }: { layout: CirculationLayout; zFrom: number; zTo: number; testid?: string } = $props();
  const W = 300, H = 120;
  const s = $derived(stairSection(layout, zFrom, zTo, W, H));
</script>

<figure class="sp" data-testid={testid}>
  <svg viewBox="0 0 {W} {H}" role="img" aria-label={t('building.stairs.preview')}>
    <line class="lv" x1="4" y1={s.sz(zFrom)} x2={W - 4} y2={s.sz(zFrom)} />
    <line class="lv" x1="4" y1={s.sz(zTo)} x2={W - 4} y2={s.sz(zTo)} />
    <text class="lt" x="6" y={s.sz(zFrom) - 3}>{lengthSaid(heightValue(zFrom))}</text>
    <text class="lt" x="6" y={s.sz(zTo) - 3}>{lengthSaid(heightValue(zTo))}</text>
    {#each s.paths as d, i (i)}<path class:ramp={s.kinds[i] === 'ramp'} class:landing={s.kinds[i] === 'landing'} {d} />{/each}
  </svg>
</figure>

<style>
  .sp { margin: 4px 0; }
  .sp svg { width: 100%; height: auto; display: block; background: var(--st-surface-2); border-radius: 4px; }
  .sp path { fill: none; stroke: var(--st-accent); stroke-width: 1.6; }
  .sp path.ramp { stroke-dasharray: 4 2; }
  .sp path.landing { stroke: var(--st-text-2); }
  .sp .lv { stroke: var(--st-hair-strong); stroke-dasharray: 3 3; }
  .sp .lt { font-size: 8px; fill: var(--st-text-3); }
</style>
