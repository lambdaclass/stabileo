<script lang="ts">
  import { t } from '../../lib/i18n';
  import Icon from '../ribbon/Icon.svelte';
  import BuildingModeButtons from '../building/BuildingModeButtons.svelte';
  import type { Workspace } from '../../lib/store/workspace-switch';
  import { modeLock } from '../../lib/store/mode-lock.svelte';

  type Props = { current: Workspace; onSwitch: (w: Workspace) => void };
  let { current, onSwitch }: Props = $props();

  const OPTIONS: Array<{ id: Workspace; icon: string; key: string; short: string }> = [
    { id: 'plane', icon: 'view2d', key: 'appShell.modePlane', short: '2D' },
    { id: 'space', icon: 'view3d', key: 'appShell.modeSpace', short: '3D' },
    { id: 'pro', icon: 'building', key: 'appShell.modeProfessional', short: 'PRO' },
  ];
</script>

<div class="ws" class:locked={modeLock.locked} data-testid="workspace-switch">
  <div class="ws-inner"><div class="ws-ctl">
    <div class="mode-toggle" data-tour="mode-toggle" role="group" aria-label={t('appShell.workspace')}>
      {#each OPTIONS as o (o.id)}
        <button
          class:active={current === o.id}
          class:pro-mode-btn={o.id === 'pro'}
          onclick={() => onSwitch(o.id)}
          aria-pressed={current === o.id}
          title={t(o.key)}
          data-testid="ws-{o.id}"
        >
          <Icon name={o.icon} size={14} /><span class="ws-long">{t(o.key)}</span><span class="ws-short">{o.short}</span>
        </button>
      {/each}
      {#if __PUBLIC_FEATURES__.buildingModes}
        <BuildingModeButtons />
      {/if}
    </div>
    <button
      class="ws-lock"
      class:on={modeLock.locked}
      onclick={() => (modeLock.locked = !modeLock.locked)}
      aria-pressed={modeLock.locked}
      title={t(modeLock.locked ? 'modeLock.unlockTip' : 'modeLock.lockTip')}
      aria-label={t(modeLock.locked ? 'modeLock.unlockTip' : 'modeLock.lockTip')}
      data-testid="ws-lock"
    ><Icon name={modeLock.locked ? 'lock' : 'unlock'} size={13} /></button>
  </div></div>
</div>

<style>
  .ws {
    flex: none;
    position: relative;
    width: 136px;
    container-type: size;
    background: var(--st-surface);
    border-right: 1px solid var(--st-hair);
    border-bottom: 1px solid var(--st-hair);
    user-select: none;
  }

  .ws-inner {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    padding: 5px 6px;
  }

  .ws-ctl {
    display: flex;
    width: 100%;
    height: min(100%, 60px);
  }

  .mode-toggle {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--st-hair-strong);
    border-right: none;
    border-radius: var(--st-radius) 0 0 var(--st-radius);
    background: var(--st-surface-2);
    overflow: hidden;
  }

  .mode-toggle button {
    display: flex;
    align-items: center;
    flex: 1;
    min-height: 0;
    gap: 6px;
    padding: 0 7px;
    background: transparent;
    border: none;
    color: var(--st-text-2);
    font: inherit;
    font-size: 0.7rem;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
  }
  .mode-toggle button + button { border-top: 1px solid var(--st-hair); }
  .mode-toggle button:hover { background: var(--st-surface-3); color: var(--st-text); }

  .mode-toggle button.active {
    background: var(--st-selected-bg);
    color: var(--st-accent);
    box-shadow: inset 2px 0 0 var(--st-accent);
  }

  .ws.locked .mode-toggle button:not(.active) { color: var(--st-text-3); }

  .ws-lock {
    align-self: stretch;
    flex: none;
    width: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 1px solid var(--st-hair-strong);
    border-radius: 0 var(--st-radius) var(--st-radius) 0;
    background: var(--st-surface-2);
    color: var(--st-text-3);
    cursor: pointer;
  }
  .ws-lock:hover { background: var(--st-surface-3); color: var(--st-text); }
  .ws-lock.on {
    color: var(--st-accent);
    background: var(--st-selected-bg);
    border-color: color-mix(in srgb, var(--st-accent) 45%, var(--st-hair-strong));
  }

  .ws-short { display: none; }

  @container (max-height: 60px) {
    .ws-inner { padding: 4px; }
    .mode-toggle { flex-direction: row; }
    .mode-toggle button { justify-content: center; padding: 0 2px; font-size: 0.64rem; }
    .mode-toggle button + button { border-top: none; border-left: 1px solid var(--st-hair); }
    .mode-toggle :global(svg), .ws-long { display: none; }
    .ws-short { display: inline; }
  }
</style>
