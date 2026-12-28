<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  /**
   * A storey's elements copied to other storeys: its beams and slabs, and the columns and walls of
   * the storey under it. What is already in a target is not copied twice (`copy-levels.ts`).
   */
  import { modelStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { sortedLevels } from '../../../lib/model/grid';
  import { copyToLevels } from '../../../lib/model/building/copy-levels';
  import type { PhysicalKind } from '../../../lib/model/physical';

  const KINDS: PhysicalKind[] = ['column', 'beam', 'brace', 'slab', 'wall'];
  const levels = $derived(sortedLevels(modelStore.grid));
  let from = $state(''), to = $state<string[]>([]), kinds = $state<PhysicalKind[]>([...KINDS]);
  $effect(() => { if (!levels.some((l) => l.id === from)) from = levels[1]?.id ?? levels[0]?.id ?? ''; });
  let said = $state<string | null>(null);
  function copy() {
    const g = modelStore.grid;
    if (!g) return;
    const r = copyToLevels(g, { from, to, kinds });
    said = r.refused ? t(`building.copyRefused.${r.refused}`) : tp('building.copied', { n: r.copied, levels: r.levels });
  }
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
</script>

{#if levels.length >= 2}
  <section class="pk-card" data-testid="building-copy">
    <h4 class="pk-heading">{t('building.copyTitle')}<InfoTip text={t('building.copyHint')} /></h4>
    <div class="ct-row">
      <label class="ct-inline">{t('building.copyFrom')}
        <select bind:value={from} data-testid="building-copy-from">{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select>
      </label>
    </div>
    <div class="ct-row" role="group" aria-label={t('building.copyTo')}>
      <span class="ct-label">{t('building.copyTo')}</span>
      {#each levels.filter((l) => l.id !== from) as l (l.id)}
        <label><input type="checkbox" checked={to.includes(l.id)} onchange={() => (to = toggle(to, l.id))} data-testid="building-copy-to-{l.name}" /> {l.name}</label>
      {/each}
    </div>
    <div class="ct-row" role="group" aria-label={t('physical.kindCol')}>
      {#each KINDS as k}
        <label><input type="checkbox" checked={kinds.includes(k)} onchange={() => (kinds = toggle(kinds, k))} /> {t(`physical.kind.${k}`)}</label>
      {/each}
    </div>
    <button class="pk-btn pk-btn-primary" onclick={copy} disabled={to.length === 0 || kinds.length === 0} data-testid="building-copy-run">{t('building.copy')}</button>
    {#if said}<p class="pk-hint" role="status" data-testid="building-copy-result">{said}</p>{/if}
  </section>
{/if}

<style>
  .ct-row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; font-size: 0.74rem; margin: 4px 0; }
  .ct-inline { display: flex; align-items: center; gap: 4px; color: var(--st-text-2); }
  .ct-label { color: var(--st-text-2); }
</style>
