<script lang="ts">
  /**
   * The incidences before solving, storey by storey (`model/building/review.ts`). A click takes the
   * reader to the storey and selects what the incidence is about.
   */
  import { uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import type { BuildingIssue } from '../../../lib/model/building/review';

  let { issues }: { issues: BuildingIssue[] } = $props();

  const byStorey = $derived.by(() => {
    const m = new Map<string, { name: string; z: number; list: BuildingIssue[] }>();
    for (const i of issues) {
      const key = i.level?.id ?? '';
      const row = m.get(key) ?? { name: i.level?.name ?? t('building.review.general'), z: i.level?.z ?? -Infinity, list: [] };
      row.list.push(i);
      m.set(key, row);
    }
    return [...m.values()].sort((a, b) => b.z - a.z);
  });
  function go(i: BuildingIssue) {
    if (i.level) uiStore.setActiveLevel(i.level.z);
    if (i.elements.length) uiStore.setSelection(new Set(), new Set(i.elements), false);
  }
</script>

<section class="pk-card" data-testid="building-review">
  {#if issues.length === 0}
    <p class="br-ok" data-testid="building-review-ok">{t('building.review.none')}</p>
  {:else}
    <p class="pk-hint">{tp('building.review.count', { n: issues.length })}</p>
    {#each byStorey as s (s.name)}
      <h5 class="br-h">{s.name}</h5>
      <ul class="br-list">
        {#each s.list as i, k (k)}
          <li><button class="br-item" class:err={i.severity === 'error'} onclick={() => go(i)} data-testid="building-issue-{i.kind}">
            {tp(`building.review.${i.kind}`, { name: i.name ?? '' })}
          </button></li>
        {/each}
      </ul>
    {/each}
  {/if}
</section>

<style>
  .br-ok { margin: 0; font-size: 0.72rem; color: var(--st-ok); }
  .br-h { margin: 6px 0 2px; font-size: 0.7rem; color: var(--st-text-2); }
  .br-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .br-item { width: 100%; text-align: left; border: none; border-left: 2px solid var(--st-warn); background: var(--st-surface-2); color: var(--st-text);
    font-size: 0.68rem; padding: 3px 6px; cursor: pointer; }
  .br-item.err { border-left-color: var(--st-danger, var(--st-accent)); }
  .br-item:hover { background: var(--st-surface-3); }
</style>
