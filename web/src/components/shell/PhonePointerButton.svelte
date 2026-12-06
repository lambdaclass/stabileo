<script lang="ts">
  /**
   * The phone bar's pointer: one button that switches between moving the view and selecting, and
   * shows the one you are in. Arming selection calls `onSelect`, where the shell shows what a
   * selection picks up. With `moveNodes`, a caret offers moving nodes too.
   */
  import { t } from '../../lib/i18n';
  import { uiStore } from '../../lib/store';
  import Icon from '../ribbon/Icon.svelte';

  let { onSelect, moveNodes = false, testid = 'pmt' }: { onSelect?: () => void; moveNodes?: boolean; testid?: string } = $props();

  let open = $state(false);
  let top = $state(0);
  let left = $state(0);
  const tool = $derived(uiStore.currentTool);
  const icon = $derived(tool === 'select' ? 'select' : tool === 'moveNodes' ? 'moveNode' : 'pan');
  const label = $derived(tool === 'select' ? t('float.select') : tool === 'moveNodes' ? t('move.nodes') : t('float.pan'));

  function flip() {
    uiStore.moveMode = 'view';
    if (tool === 'moveNodes' || tool === 'select') { uiStore.currentTool = 'pan'; return; }
    uiStore.currentTool = 'select';
    onSelect?.();
  }

  function pick(next: 'pan' | 'moveNodes' | 'select') {
    open = false;
    if (next === 'select') { uiStore.moveMode = 'view'; uiStore.currentTool = 'select'; onSelect?.(); return; }
    uiStore.moveMode = next === 'moveNodes' ? 'nodes' : 'view';
    uiStore.currentTool = next;
  }

  function toggleMenu(e: MouseEvent) {
    if (open) { open = false; return; }
    const box = (e.currentTarget as HTMLElement).closest('.ppb')!.getBoundingClientRect();
    top = Math.round(box.bottom + 4);
    left = Math.round(Math.max(4, Math.min(box.left, window.innerWidth - 264)));
    open = true;
  }
</script>

<svelte:window onkeydown={(e) => { if (open && e.key === 'Escape') open = false; }} />

<div class="ppb" class:split={moveNodes}>
  <button
    class="ppb-face"
    class:armed={tool === 'select' || tool === 'moveNodes'}
    onclick={flip}
    title={label}
    aria-label={label}
    data-testid="{testid}-pointer"
    data-tool={tool}
  ><Icon name={icon} size={19} /></button>
  {#if moveNodes}
    <button
      class="ppb-more"
      class:open
      onclick={toggleMenu}
      aria-expanded={open}
      aria-label={t('move.title')}
      data-testid="{testid}-pointer-more"
    ><span class="ppb-caret" aria-hidden="true"></span></button>
  {/if}
</div>

{#if open}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="ppb-backdrop" onclick={() => (open = false)}></div>
  <div class="ppb-menu" style:top="{top}px" style:left="{left}px" data-testid="{testid}-pointer-menu">
    <button class="ppb-item" class:active={tool === 'pan'} onclick={() => pick('pan')} data-testid="{testid}-pointer-pan">
      <Icon name="pan" size={17} /><span>{t('move.view')}</span>
    </button>
    <button class="ppb-item" class:active={tool === 'moveNodes'} onclick={() => pick('moveNodes')} data-testid="{testid}-pointer-nodes">
      <Icon name="moveNode" size={17} /><span>{t('move.nodes')}</span>
    </button>
    <button class="ppb-item" class:active={tool === 'select'} onclick={() => pick('select')} data-testid="{testid}-pointer-select">
      <Icon name="select" size={17} /><span>{t('float.select')}</span>
    </button>
  </div>
{/if}

<style>
  .ppb { flex: 1 1 0; min-width: 0; display: flex; }
  .ppb.split { flex: 1.35 1 0; }
  .ppb-face, .ppb-more {
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: 1px solid transparent;
    color: var(--st-text-2);
    cursor: pointer;
    touch-action: manipulation;
  }
  .ppb-face { flex: 1 1 auto; min-width: 0; border-radius: var(--st-radius); }
  .split .ppb-face { border-radius: var(--st-radius) 0 0 var(--st-radius); }
  .ppb-more { flex: none; width: 16px; padding: 0; border-radius: 0 var(--st-radius) var(--st-radius) 0; }
  .ppb-face:hover, .ppb-more:hover { color: var(--st-text); background: var(--st-surface-2); }
  .ppb-face.armed { background: var(--st-surface-3); color: var(--st-text); }
  .ppb-more.open { background: var(--st-selected-bg); color: var(--st-accent); }
  .ppb-caret { width: 0; height: 0; border-left: 4px solid transparent; border-right: 4px solid transparent; border-top: 5px solid currentColor; }

  .ppb-backdrop { position: fixed; inset: 0; z-index: 600; }
  .ppb-menu {
    position: fixed;
    z-index: 601;
    width: min(260px, calc(100vw - 8px));
    padding: 4px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: 8px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  }
  .ppb-item {
    width: 100%;
    min-height: 44px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 10px;
    background: none;
    border: none;
    border-radius: 6px;
    color: var(--st-text);
    font: inherit;
    font-size: 0.88rem;
    text-align: left;
    cursor: pointer;
  }
  .ppb-item:hover { background: var(--st-surface-2); }
  .ppb-item.active { color: var(--st-accent); }
</style>
