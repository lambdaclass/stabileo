<script lang="ts">
  import { menuPlace } from '../../lib/ui/menu-place';
  /**
   * The phone bar's view control, at the right end of the row: its face is the view command used
   * last (zoom to fit until another is chosen) and its caret lists the rest. A plane model has only
   * zoom to fit, so it gets the face alone.
   */
  import { t } from '../../lib/i18n';
  import { cameraActions } from '../../lib/pro/camera-actions';
  import Icon from '../ribbon/Icon.svelte';

  let { space, testid = 'pmt' }: { space: boolean; testid?: string } = $props();

  let open = $state(false);
  let pickId = $state('fit');
  let place = $state('');
  const actions = $derived(space ? cameraActions() : cameraActions().filter((a) => a.id === 'fit'));
  const picked = $derived(actions.find((a) => a.id === pickId) ?? actions[0]);

  function toggle(e: MouseEvent) {
    if (open) { open = false; return; }
    place = menuPlace((e.currentTarget as HTMLElement).closest('.pvb')!.getBoundingClientRect(), window.innerHeight);
    open = true;
  }
</script>

<svelte:window onkeydown={(e) => { if (open && e.key === 'Escape') open = false; }} />

{#if picked}
<div class="pvb">
  <button
    class="pvb-face"
    class:armed={picked.active?.() ?? false}
    onclick={() => picked.run()}
    title={t(picked.labelKey)}
    aria-label={t(picked.labelKey)}
    data-testid="{testid}-camera"
  >
    {#if picked.icon}<Icon name={picked.icon} size={19} />{:else}<span class="pvb-glyph">{picked.glyph}</span>{/if}
  </button>
  {#if actions.length > 1}
    <button
      class="pvb-more"
      class:open
      onclick={toggle}
      aria-expanded={open}
      aria-label={t('viewport3d.viewOptions')}
      data-testid="{testid}-camera-more"
    ><span class="pvb-caret" aria-hidden="true"></span></button>
  {/if}
</div>

{#if open}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="pvb-backdrop" onclick={() => (open = false)}></div>
  <div class="pvb-menu" style={place} data-testid="{testid}-camera-menu">
    {#each actions as a (a.id)}
      <button
        class="pvb-item"
        class:active={a.active?.() ?? false}
        data-testid="{testid}-cam-{a.id}"
        onclick={() => { pickId = a.id; a.run(); open = false; }}
      >
        <span class="pvb-item-icon">{#if a.icon}<Icon name={a.icon} size={17} />{:else}{a.glyph}{/if}</span>
        <span>{t(a.labelKey)}</span>
      </button>
    {/each}
  </div>
{/if}
{/if}

<style>
  /* One slot of the bar like any other; the caret is a corner of it, as on Basic's Results. */
  .pvb { position: relative; flex: 1 1 0; min-width: 0; display: flex; }
  .pvb-face {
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
  .pvb-more {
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
  .pvb-face:hover, .pvb-more:hover { color: var(--st-text); }
  .pvb-face:hover { background: var(--st-surface-2); }
  .pvb-face.armed { background: var(--st-surface-3); color: var(--st-text); }
  .pvb-more.open { color: var(--st-accent); }
  .pvb-glyph { font-size: 0.95rem; line-height: 1; }
  .pvb-caret { width: 0; height: 0; border-left: 3.5px solid transparent; border-right: 3.5px solid transparent; border-top: 4px solid currentColor; opacity: 0.75; }

  .pvb-backdrop { position: fixed; inset: 0; z-index: 600; }
  .pvb-menu {
    position: fixed;
    right: 4px;
    z-index: 601;
    width: min(260px, calc(100vw - 8px));
    padding: 4px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: 8px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  }
  .pvb-item {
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
  .pvb-item:hover { background: var(--st-surface-2); }
  .pvb-item.active { color: var(--st-accent); }
  .pvb-item-icon { width: 22px; display: flex; justify-content: center; color: var(--st-text-2); }
</style>
