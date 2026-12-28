<script lang="ts">
  /**
   * The incidences before solving, storey by storey (`model/building/review.ts`). A click takes the
   * reader to the storey and selects what the incidence is about.
   */
  import { uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import type { BuildingIssue } from '../../../lib/model/building/review';
  import { selectPhysical } from '../../../lib/model/building/edit-physical';
  import { editCirculation, editCirculationWhy } from '../../../lib/model/building/element-edits';
  import { buildingUi } from '../../../lib/store/building-ui.svelte';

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
    if (i.group !== undefined) selectPhysical([i.group]);
    else if (i.elements.length) uiStore.setSelection(new Set(), new Set(i.elements), false);
  }
  /** A stair whose plates meet a slab, put on its supports as loads instead, which can be solved. */
  function joinSlab(i: BuildingIssue) {
    if (i.group === undefined) return;
    if (editCirculation(i.group, { joined: true }, buildingUi.material('slab')) === null) uiStore.toast(t('building.elements.refused.stair'), 'error');
  }

  /** The stair's loads taken off and placed again from what it keeps, its live load as the message says: one undo step. */
  function relay(i: BuildingIssue) {
    if (i.group === undefined) return;
    const r = editCirculationWhy(i.group, {}, buildingUi.material('slab'));
    if (!('id' in r)) uiStore.toast(r.refused === 'transfer' ? tp('building.elements.refused.stairTransfer', { name: i.name ?? '' }) : t('building.elements.refused.stair'), 'error');
  }

  function asLoads(i: BuildingIssue) {
    if (i.group === undefined) return;
    const r = editCirculationWhy(i.group, { asLoads: true }, buildingUi.material('slab'));
    if (!('id' in r)) uiStore.toast(r.refused === 'transfer' ? tp('building.elements.refused.stairTransfer', { name: i.name ?? '' }) : t('building.elements.refused.stair'), 'error');
  }
</script>

<section class="pk-card" data-testid="building-review">
  {#if issues.length === 0}
    <p class="br-ok" data-testid="building-review-ok">{t('building.review.none')}</p>
  {:else}
    <p class="pk-hint">{tp('building.review.count', { n: issues.filter((i) => i.severity !== 'info').length })}</p>
    {#each byStorey as s (s.name)}
      <h5 class="br-h">{s.name}</h5>
      <ul class="br-list">
        {#each s.list as i, k (k)}
          <li class="br-row"><button class="br-item" class:err={i.severity === 'error'} class:info={i.severity === 'info'} onclick={() => go(i)} data-testid="building-issue-{i.kind}">
            {tp(`building.review.${i.kind}`, { name: i.name ?? '', slab: i.slab ?? '', n: i.n ?? 0, live: i.live ?? 0 })}
          </button>
          {#if i.kind === 'stairFootChanged' || i.kind === 'stairHeadChanged' || i.kind === 'stairLoadsUntraced'}<button class="pk-btn br-fix" onclick={() => relay(i)} data-testid="building-issue-relay-{i.name}">{t('building.review.stairRelay')}</button>{/if}
          {#if i.kind === 'stairOnSlab'}<button class="pk-btn br-fix" onclick={() => joinSlab(i)} data-testid="building-issue-join-{i.name}">{t('joints.stairJoin')}</button><button class="pk-btn br-fix" onclick={() => asLoads(i)} data-testid="building-issue-fix-{i.name}">{t('building.review.stairAsLoads')}</button>{/if}</li>
        {/each}
      </ul>
    {/each}
  {/if}
</section>

<style>
  .br-ok { margin: 0; font-size: 0.74rem; color: var(--st-ok); }
  .br-h { margin: 6px 0 2px; font-size: 0.74rem; color: var(--st-text-2); }
  .br-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .br-item { width: 100%; text-align: left; border: none; background: var(--st-warn-bg); color: var(--st-text);
    font-size: 0.74rem; padding: 3px 6px; cursor: pointer;
    border-radius: var(--st-radius);
  }
  .br-item.err { background: color-mix(in srgb, var(--st-danger, var(--st-accent)) 10%, transparent); }
  .br-item.info { background: var(--st-surface-2); color: var(--st-text-2); }
  .br-item:hover { background: var(--st-surface-3); }
  .br-row { display: flex; gap: 4px; align-items: stretch; }
  .br-fix { flex: none; font-size: 0.74rem; white-space: nowrap; }
</style>
