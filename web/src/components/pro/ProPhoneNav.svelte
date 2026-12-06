<script lang="ts">
  /**
   * The phone sheet's pinned head: one row naming where the sheet is (stage › command) that
   * folds the stage's command grid in and out. It sits OUTSIDE `.pro-content`, so it stays put
   * while the grid and the tab's content scroll under it. State comes from `PhoneShell`.
   */
  import { t } from '../../lib/i18n';
  import { uiStore } from '../../lib/store';
  import Icon from '../ribbon/Icon.svelte';
  import type { PhoneShell } from '../../lib/pro/phone-shell.svelte';

  const { shell }: { shell: PhoneShell } = $props();

  const TAB_KEY: Record<string, string> = { ai: 'ai.title', settings: 'config.title', selection: 'ribbon.selection' };
  const stageName = $derived(!shell.stage || (shell.onProject && !shell.gridOpen) ? '' : t(shell.stage.labelKey));
  const place = $derived(
    shell.onProject ? t('ribbon.project')
    : shell.here ? (shell.here.label ?? t(shell.here.labelKey))
    : TAB_KEY[uiStore.proActiveTab] ? t(TAB_KEY[uiStore.proActiveTab]!) : '',
  );
</script>

{#if uiStore.isMobile}
  <div class="pro-mobile-nav">
    <button
      class="pm-head"
      class:open={shell.gridOpen}
      onclick={() => { shell.gridOpen = !shell.gridOpen; }}
      aria-expanded={shell.gridOpen}
      data-testid="pm-grid-toggle"
    >
      {#if stageName}<span class="pm-stage" data-testid="pm-stage">{stageName}</span>{/if}
      {#if place && !shell.gridOpen}
        {#if stageName}<span class="pm-sep" aria-hidden="true">›</span>{/if}
        {#if shell.here?.icon}<span class="pm-icon"><Icon name={shell.here.icon} size={15} rotate={shell.here.rotate ?? 0} /></span>{/if}
        <span class="pm-place" data-testid="pm-place">{place}</span>
      {/if}
      <span class="pm-chev" aria-hidden="true"><svg viewBox="0 0 12 8" width="12" height="8"><path d="M1.5 1.5L6 6l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg></span>
    </button>

    {#if uiStore.currentTool === 'select'}
      <div class="pm-select-modes" data-testid="pm-select-modes">
        {#each [
          { id: 'nodes', key: 'float.selectNodes' },
          { id: 'elements', key: 'float.selectElements' },
          { id: 'shells', key: 'float.selectShells' },
          { id: 'supports', key: 'float.selectSupports' },
          { id: 'loads', key: 'float.selectLoads' },
        ] as const as sm (sm.id)}
          <button
            class="pm-sel"
            class:active={uiStore.selectMode === sm.id}
            onclick={() => uiStore.selectMode = sm.id}
          >{t(sm.key)}</button>
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .pro-mobile-nav {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 0 48px 6px 8px;
    border-bottom: 1px solid var(--st-hair);
    flex-shrink: 0;
    background: var(--st-surface);
  }

  .pm-head {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    min-height: 40px;
    margin-top: 4px;
    padding: 0 4px 0 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: 8px;
    color: var(--st-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
    transition: background 0.12s, border-color 0.12s;
  }
  .pm-head:active { background: var(--st-surface-3); }
  .pm-head.open { border-color: color-mix(in srgb, var(--st-accent) 55%, transparent); }
  .pm-head:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }

  .pm-stage {
    flex: none;
    font-family: var(--st-mono);
    font-size: 0.66rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--st-text-2);
  }
  .pm-sep { flex: none; color: var(--st-text-3); }
  .pm-icon { display: flex; flex: none; color: var(--st-accent); }
  .pm-place {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.86rem;
    font-weight: 600;
  }

  .pm-chev {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    margin-left: auto;
    border-radius: 6px;
    background: var(--st-surface-3);
    color: var(--st-text);
    transition: transform 0.15s;
  }
  .pm-head.open .pm-chev { transform: rotate(180deg); }

  .pm-select-modes {
    display: flex;
    gap: 3px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .pm-sel {
    flex: none;
    min-height: 30px;
    padding: 0 9px;
    font-size: 0.7rem;
    color: var(--st-text-2);
    background: var(--st-surface-3);
    border: 1px solid var(--st-surface-3);
    border-radius: 4px;
    cursor: pointer;
  }
  .pm-sel:hover { color: var(--st-text); }
  .pm-sel.active { color: var(--st-text-on-accent); background: var(--st-accent-fill); border-color: var(--st-danger); }
</style>
