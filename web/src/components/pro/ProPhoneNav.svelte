<script lang="ts">
  /**
   * The phone sheet's pinned head. Inside a command it reads "‹ STAGE  Place": the stage is the
   * way back to its commands, the place is a title. Over the commands it reads "STAGE" with the
   * way back to the place at the right. Either button is the one toggle (`pm-grid-toggle`), and
   * nothing else in the row reacts to a tap. It sits OUTSIDE `.pro-content`, so it stays put
   * while the grid and the tab's content scroll under it. State comes from `PhoneShell`.
   */
  import { t } from '../../lib/i18n';
  import { uiStore } from '../../lib/store';
  import Icon from '../ribbon/Icon.svelte';
  import type { PhoneShell } from '../../lib/pro/phone-shell.svelte';
  import { selectKindsFor } from '../../lib/model/select-kinds';

  const { shell }: { shell: PhoneShell } = $props();

  const TAB_KEY: Record<string, string> = { ai: 'ai.title', settings: 'config.title', selection: 'ribbon.selection' };
  const stageName = $derived(shell.stage ? t(shell.stage.labelKey) : '');
  const place = $derived(
    shell.onProject ? t('ribbon.project')
    : shell.here ? (shell.here.label ?? t(shell.here.labelKey))
    : TAB_KEY[uiStore.proActiveTab] ? t(TAB_KEY[uiStore.proActiveTab]!) : '',
  );
  const kinds = selectKindsFor(true);
  const allOn = $derived(uiStore.allKindsOn(kinds.map((k) => k.id)));
</script>

{#snippet where()}
  {#if shell.here?.icon && !shell.onProject}<span class="pm-icon"><Icon name={shell.here.icon} size={15} rotate={shell.here.rotate ?? 0} /></span>{/if}
  <span class="pm-place" data-testid="pm-place">{place}</span>
{/snippet}

{#if uiStore.isMobile}
  <div class="pro-mobile-nav">
    <div class="pm-head" class:open={shell.gridOpen}>
      {#if shell.gridOpen}
        {#if stageName}<span class="pm-stage" data-testid="pm-stage">{stageName}</span>{/if}
        <button class="pm-toggle pm-return" onclick={() => { shell.gridOpen = false; }} aria-expanded="true"
          aria-label={place ? place : t('pro.phoneHideCommands')} data-testid="pm-grid-toggle">
          {#if place}{@render where()}{/if}<span class="pm-arrow" aria-hidden="true">›</span>
        </button>
      {:else}
        {#if stageName}
          <button class="pm-toggle pm-back" onclick={() => { shell.gridOpen = true; }} aria-expanded="false"
            aria-label={t('pro.phoneBackToStage').replace('{stage}', stageName)} data-testid="pm-grid-toggle">
            <span class="pm-arrow" aria-hidden="true">‹</span><span class="pm-stage" data-testid="pm-stage">{stageName}</span>
          </button>
        {/if}
        {#if place}<span class="pm-title">{@render where()}</span>{/if}
      {/if}
    </div>

    {#if uiStore.currentTool === 'select'}
      <div class="pm-select-modes" data-testid="pm-select-modes">
        {#each kinds as k (k.id)}
          {@const on = uiStore.selectsKind(k.id)}
          <button class="pm-sel" class:active={on} aria-pressed={on} title={t(k.hint)}
            onclick={() => uiStore.toggleSelectKind(k.id)} data-testid="pm-select-{k.id}">{t(k.key)}</button>
        {/each}
        <button class="pm-sel" class:active={allOn} aria-pressed={allOn} title={t('selection.allTip')}
          onclick={() => uiStore.toggleAllKinds(kinds.map((k) => k.id))} data-testid="pm-select-all">{t('selection.all')}</button>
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
    gap: 10px;
    min-width: 0;
    min-height: 40px;
    margin-top: 4px;
  }
  .pm-toggle {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    max-width: 60%;
    padding: 0 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: 8px;
    color: var(--st-text);
    font: inherit;
    cursor: pointer;
    touch-action: manipulation;
  }
  .pm-toggle:active { background: var(--st-surface-3); }
  .pm-toggle:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .pm-return { margin-left: auto; border-color: color-mix(in srgb, var(--st-accent) 55%, transparent); }
  .pm-arrow { flex: none; font-size: 1.1rem; line-height: 1; color: var(--st-text-2); }
  .pm-title { display: flex; align-items: center; gap: 6px; min-width: 0; }

  .pm-stage {
    flex: none;
    font-family: var(--st-mono);
    font-size: 0.66rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--st-text-2);
  }
  .pm-icon { display: flex; flex: none; color: var(--st-accent); }
  .pm-place {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.86rem;
    font-weight: 600;
  }
  .pm-return .pm-place { font-size: 0.78rem; font-weight: 500; }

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
