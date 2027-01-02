<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { currentBuilding } from '../../../lib/building/project';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  let { removable = true }: { removable?: boolean } = $props();
  const b = $derived(currentBuilding());
  const list = $derived([...worksUi.selected].map((u) => b.byUid.get(u)).filter((e): e is NonNullable<typeof e> => !!e));
</script>

<div class="chips">
  {#each list as e (e.uid)}<span>{t(`bim.kind.${e.kind}`)} {e.mark}<small>{b.levels.find((l) => l.id === e.levelId)?.name}</small>{#if removable}<button type="button" class="mini" onclick={() => worksUi.pick([...worksUi.selected].filter((u) => u !== e.uid))} aria-label={t('bim.delete')}>×</button>{/if}</span>{/each}
  {#if !list.length}<em>{t('works.noneChosen')}</em>{/if}
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; gap: 5px; max-height: 132px; overflow: auto; }
  span { display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px; font-size: 0.76rem; background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: 99px; }
  small { color: var(--st-text-2); font-size: 0.68rem; } em { color: var(--st-text-2); font-size: 0.78rem; font-style: normal; }
  button { border: none; background: none; color: var(--st-text-2); font-size: 1rem; line-height: 1; padding: 0 2px; cursor: pointer; }
  @media (max-width: 767px) { span { padding: 7px 11px; } button { padding: 2px 6px; } }
</style>
