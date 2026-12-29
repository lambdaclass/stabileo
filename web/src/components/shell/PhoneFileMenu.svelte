<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../../lib/i18n';
  import { menuPlace } from '../../lib/ui/menu-place';
  import FileMenuItems from './FileMenuItems.svelte';

  type Props = {
    pro: boolean;
    onProject: () => void;
    /** After File → New: a phone shell closes the sheet the old model had open. */
    onNew?: () => void;
    trigger: Snippet<[{ open: boolean; toggle: (e: MouseEvent) => void; label: string }]>;
  };
  let { pro, onProject, onNew, trigger }: Props = $props();

  let open = $state(false);
  let place = $state('');
  let left = $state(0);

  function toggle(e: MouseEvent) {
    if (open) { open = false; return; }
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    place = menuPlace(box, window.innerHeight);
    left = Math.round(Math.max(4, box.left));
    open = true;
  }
</script>

<svelte:window onkeydown={(e) => { if (open && e.key === 'Escape') open = false; }} />

{@render trigger({ open, toggle, label: t('appShell.file') })}

{#if open}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="pfm-backdrop" onclick={() => (open = false)}></div>
  <div class="pfm-pop" role="menu" style="{place};left:{left}px" data-testid="phone-file-menu">
    <FileMenuItems {pro} {onProject} {onNew} onDone={() => (open = false)} />
  </div>
{/if}

<style>
  .pfm-backdrop {
    position: fixed;
    inset: 0;
    z-index: 600;
  }

  .pfm-pop {
    position: fixed;
    z-index: 601;
    width: min(260px, calc(100vw - 8px));
    padding: 4px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: 8px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  }
</style>
