<script lang="ts">
  import { i18n } from '../../lib/i18n';
  import { buildingMode, BUILDING_MODES } from '../../lib/building/mode.svelte';
  import { modeName } from '../../lib/building/mode-names';
</script>

<div class="bmb" role="group">
  {#each BUILDING_MODES as m (m)}
    <button onclick={() => buildingMode.enter(m)} aria-pressed={buildingMode.current === m} disabled={buildingMode.loading === m} title={modeName(m, i18n.locale)} data-testid="ws-{m}">{modeName(m, i18n.locale)}</button>
  {/each}
</div>

<style>
  .bmb { display: flex; flex: 1.05; min-height: 0; border-top: 1px solid var(--st-hair); }
  button { flex: 1; min-width: 0; padding: 0 3px; border: none; background: transparent; color: var(--st-text-2); font: inherit; font-size: 0.64rem; font-weight: 600; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  button + button { border-left: 1px solid var(--st-hair); }
  button:hover { background: var(--st-surface-3); color: var(--st-text); }
  button:disabled { opacity: 0.6; cursor: progress; }
</style>
