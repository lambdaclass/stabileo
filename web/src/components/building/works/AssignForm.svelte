<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { assignTo, currentSchedule } from '../../../lib/building/works/schedule';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import ElementChips from './ElementChips.svelte';
  let { onsaved }: { onsaved: () => void } = $props();
  const plan = $derived(currentSchedule());
  function put(id: string | null, name: string) { const n = worksUi.selected.size; assignTo([...worksUi.selected], id); uiStore.toast(tp('works.plan.assigned', { n, name }), 'success'); worksUi.pick([]); onsaved(); }
</script>

<p class="lb">{t('works.elements')}</p>
<ElementChips />
<p class="lb">{t('works.plan.assignTo')}</p>
{#if !plan}<p class="sub">{t('works.plan.noneYet')}</p>{:else}
  {#each plan.rows as r (r.phase.id)}<button class="line" disabled={!worksUi.selected.size} onclick={() => put(r.phase.id, r.phase.name)} data-testid="assign-row"><span>{r.phase.name}</span><em>{r.uids.length}</em></button>{/each}
  <button class="link" disabled={!worksUi.selected.size} onclick={() => put(null, t('works.plan.noPhase'))}>{t('works.plan.unassign')}</button>
{/if}
