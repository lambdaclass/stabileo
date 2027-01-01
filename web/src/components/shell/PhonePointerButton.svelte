<script lang="ts">
  import { menuPlace } from '../../lib/ui/menu-place';
  /**
   * The phone bar's pointer: one button that switches between moving the view and selecting, and
   * shows the one you are in. Arming selection calls `onSelect`, where the shell shows what a
   * selection picks up. Its caret lists the ways the pointer works (moving nodes too, with
   * `moveNodes`) and what a tap selects; choosing what to select arms selecting.
   */
  import { t } from '../../lib/i18n';
  import { uiStore } from '../../lib/store';
  import Icon from '../ribbon/Icon.svelte';
  import { selectKindsFor } from '../../lib/model/select-kinds';

  let { onSelect, moveNodes = false, testid = 'pmt' }: { onSelect?: () => void; moveNodes?: boolean; testid?: string } = $props();

  let open = $state(false);
  let place = $state('');
  let left = $state(0);
  const tool = $derived(uiStore.currentTool);
  const icon = $derived(tool === 'select' ? 'select' : tool === 'moveNodes' ? 'moveNode' : 'pan');
  const label = $derived(tool === 'select' ? t('float.select') : tool === 'moveNodes' ? t('move.nodes') : t('float.pan'));
  const kinds = $derived(selectKindsFor(uiStore.appMode === 'pro'));
  const allOn = $derived(uiStore.allKindsOn(kinds.map((k) => k.id)));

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

  function selecting(change: () => void) {
    change();
    if (tool !== 'select') { uiStore.moveMode = 'view'; uiStore.currentTool = 'select'; onSelect?.(); }
  }

  function toggleMenu(e: MouseEvent) {
    if (open) { open = false; return; }
    const box = (e.currentTarget as HTMLElement).closest('.ppb')!.getBoundingClientRect();
    place = menuPlace(box, window.innerHeight);
    left = Math.round(Math.max(4, Math.min(box.left, window.innerWidth - 284)));
    open = true;
  }
</script>

<svelte:window onkeydown={(e) => { if (open && e.key === 'Escape') open = false; }} />

<div class="ppb">
  <button
    class="ppb-face"
    class:armed={tool === 'select' || tool === 'moveNodes'}
    onclick={flip}
    title={label}
    aria-label={label}
    data-testid="{testid}-pointer"
    data-tool={tool}
  ><Icon name={icon} size={19} /></button>
  <button
    class="ppb-more"
    class:open
    onclick={toggleMenu}
    aria-expanded={open}
    aria-haspopup="menu"
    aria-label={t('move.title')}
    data-testid="{testid}-pointer-more"
  ><span class="ppb-caret" aria-hidden="true"></span></button>
</div>

{#if open}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="ppb-backdrop" onclick={() => (open = false)}></div>
  <div class="ppb-menu" style="{place};left:{left}px" data-testid="{testid}-pointer-menu">
    <button class="ppb-item" class:active={tool === 'pan'} onclick={() => pick('pan')} data-testid="{testid}-pointer-pan">
      <Icon name="pan" size={17} /><span>{t('move.view')}</span>
    </button>
    {#if moveNodes}
      <button class="ppb-item" class:active={tool === 'moveNodes'} onclick={() => pick('moveNodes')} data-testid="{testid}-pointer-nodes">
        <Icon name="moveNode" size={17} /><span>{t('move.nodes')}</span>
      </button>
    {/if}
    <button class="ppb-item" class:active={tool === 'select'} onclick={() => pick('select')} data-testid="{testid}-pointer-select">
      <Icon name="select" size={17} /><span>{t('float.select')}</span>
    </button>
    <div class="ppb-kinds" role="group" aria-label={t('float.select')}>
      {#each kinds as k (k.id)}
        {@const on = tool === 'select' && uiStore.selectsKind(k.id)}
        <button class="ppb-kind" class:on aria-pressed={on} title={t(k.hint)}
          onclick={() => selecting(() => { if (!(tool !== 'select' && !allOn && uiStore.selectsKind(k.id))) uiStore.toggleSelectKind(k.id); })}
          data-testid="{testid}-select-{k.id}">{t(k.key)}</button>
      {/each}
      <button class="ppb-kind" class:on={tool === 'select' && allOn} aria-pressed={tool === 'select' && allOn} title={t('selection.allTip')}
        onclick={() => selecting(() => { if (!(tool !== 'select' && allOn)) uiStore.toggleAllKinds(kinds.map((k) => k.id)); })}
        data-testid="{testid}-select-all">{t('selection.all')}</button>
    </div>
  </div>
{/if}

<style>
  /* One slot of the bar like any other; the caret is a corner of it, as on Basic's Results. */
  .ppb { position: relative; flex: 1 1 0; min-width: 0; display: flex; }
  .ppb-face {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: 1px solid transparent;
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    cursor: pointer;
    touch-action: manipulation;
  }
  .ppb-more {
    position: absolute;
    right: 0;
    bottom: 0;
    /* A corner, never the middle: a tap on the icon must reach the face even in a 40 px slot. */
    width: 18px;
    height: 18px;
    display: flex;
    align-items: flex-end;
    justify-content: flex-end;
    padding: 0 4px 4px 0;
    background: none;
    border: none;
    border-radius: 0 0 var(--st-radius) 0;
    color: var(--st-text-2);
    cursor: pointer;
    touch-action: manipulation;
  }
  .ppb-face:hover { color: var(--st-text); background: var(--st-surface-2); }
  .ppb-more:hover { color: var(--st-text); }
  .ppb-face.armed { background: var(--st-surface-3); color: var(--st-text); }
  .ppb-more.open { color: var(--st-accent); }
  .ppb-caret { width: 0; height: 0; border-left: 3.5px solid transparent; border-right: 3.5px solid transparent; border-top: 4px solid currentColor; opacity: 0.75; }

  .ppb-backdrop { position: fixed; inset: 0; z-index: 600; }
  .ppb-menu {
    position: fixed;
    z-index: 601;
    width: min(280px, calc(100vw - 8px));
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
  /* What a tap takes while selecting, under Select: a word each, several at once. */
  .ppb-kinds { display: flex; flex-wrap: wrap; gap: 4px; padding: 2px 10px 8px 37px; }
  .ppb-kind {
    min-height: 32px;
    padding: 0 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: 6px;
    color: var(--st-text-2);
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .ppb-kind.on { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
</style>
