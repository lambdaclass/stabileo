<script lang="ts">
  /**
   * The ids of one kind of entity, on or off, beside the controls that make that kind: the same
   * setting as View and Settings, so turning it off in either place turns it off in both.
   */
  import { uiStore } from '../lib/store';
  import { t } from '../lib/i18n';

  type Kind = 'nodes' | 'members' | 'shells';
  interface Props { kind: Kind; look: 'panel' | 'bar'; testid?: string }
  const { kind, look, testid = `ids-${kind}` }: Props = $props();

  const TITLE: Record<Kind, string> = { nodes: 'config.nodeIds', members: 'config.elementIds', shells: 'config.shellIds' };

  const space = $derived(uiStore.is3DWorkspace);
  const shown = $derived(kind === 'nodes'
    ? (space ? uiStore.showNodeLabels3D : uiStore.showNodeLabels)
    : kind === 'members'
      ? (space ? uiStore.showElementLabels3D : uiStore.showElementLabels)
      : uiStore.showShellLabels3D);

  function set(on: boolean) {
    if (kind === 'nodes') { if (space) uiStore.showNodeLabels3D = on; else uiStore.showNodeLabels = on; }
    else if (kind === 'members') { if (space) uiStore.showElementLabels3D = on; else uiStore.showElementLabels = on; }
    else uiStore.showShellLabels3D = on;
  }
</script>

<label class="ids {look}" class:on={shown} title={t(TITLE[kind])} data-testid={testid}>
  <input type="checkbox" checked={shown} onchange={(e) => set(e.currentTarget.checked)} data-testid="{testid}-check" />
  <span>{t('ids.toggle')}</span>
</label>

<style>
  .ids {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 1px solid var(--st-hair-strong);
    background: var(--st-surface-2);
    color: var(--st-text-2);
    font: inherit;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    flex: none;
  }
  .ids:hover { color: var(--st-text); border-color: var(--st-accent); }
  .ids.on { color: var(--st-text); }
  .ids:focus-within { outline: 2px solid var(--st-focus); outline-offset: 2px; }
  .ids input { margin: 0; width: 11px; height: 11px; accent-color: var(--st-accent); cursor: pointer; }
  .ids input:focus-visible { outline: none; }

  .panel { padding: 0.24rem 0.45rem; border-radius: var(--st-radius); font-size: 0.7rem; }
  .bar { padding: 0 7px; height: 20px; border-radius: 4px; font-size: 0.7rem; }
  :global(.dt-tool-options) .bar { height: 34px; padding: 0 12px; font-size: 0.82rem; }
  :global(.dt-tool-options) .bar input { width: 14px; height: 14px; }
</style>
