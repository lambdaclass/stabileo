<script lang="ts">
  import type { Snippet } from 'svelte';
  import { i18n, t } from '../../lib/i18n';
  import { buildingMode, BUILDING_MODES, type BuildingMode } from '../../lib/building/mode.svelte';
  import { modeName } from '../../lib/building/mode-names';
  import type { Workspace } from '../../lib/store/workspace-switch';

  let { mode, children }: { mode: BuildingMode; children?: Snippet } = $props();
  const BACK: Array<{ id: Workspace; short: string; key: string }> = [{ id: 'plane', short: '2D', key: 'appShell.modePlane' }, { id: 'space', short: '3D', key: 'appShell.modeSpace' }, { id: 'pro', short: 'PRO', key: 'appShell.modeProfessional' }];
</script>

<div class="bar">
  <div class="modes" role="group" aria-label={t('appShell.workspace')}>
    {#each BACK as w (w.id)}<button onclick={() => buildingMode.leave(w.id)} title={t(w.key)} data-testid="mode-{w.id}">{w.short}</button>{/each}
    {#each BUILDING_MODES as m (m)}<button class:on={mode === m} aria-pressed={mode === m} onclick={() => buildingMode.enter(m)} data-testid="mode-{m}">{modeName(m, i18n.locale)}</button>{/each}
  </div>
  {@render children?.()}
</div>

<style>
  .bar { display: flex; align-items: center; gap: 10px; padding: 7px 12px; background: var(--st-surface); border-bottom: 1px solid var(--st-hair); flex: none; position: relative; z-index: 10; }
  .modes { display: flex; flex: none; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; }
  button { height: 30px; padding: 0 10px; border: none; background: var(--st-surface-2); color: var(--st-text-2); font: inherit; font-size: 0.74rem; font-weight: 600; cursor: pointer; white-space: nowrap; }
  button + button { border-left: 1px solid var(--st-hair); }
  button:hover { background: var(--st-surface-3); color: var(--st-text); }
  .on { background: var(--st-accent-fill) !important; color: var(--st-text-on-accent) !important; }
  @media (max-width: 767px) { .bar { flex-wrap: wrap; gap: 6px; padding: 6px 8px; } .modes { display: none; } }
</style>
