<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { tk } from './i18n';

  let { label, children }: { label: string; children: Snippet } = $props();
  const uid = $props.id();
  let open = $state(false);
  let root = $state<HTMLElement>();
  let bubble = $state<HTMLElement>();
  let shift = $state(0);

  $effect(() => {
    if (!open || !bubble) return;
    const box = bubble.getBoundingClientRect(), margin = 12, moved = untrack(() => shift);
    shift = Math.max(margin - box.left + moved, 0) - Math.max(box.right - moved - (document.documentElement.clientWidth - margin), 0);
    const away = (e: Event) => { if (!root?.contains(e.target as Node)) open = false; };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { open = false; root?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', key); };
  });
</script>

<span class="info" bind:this={root}>
  <button type="button" aria-expanded={open} aria-controls={uid} aria-label={tk('studio.about', { what: label })} onclick={() => { shift = 0; open = !open; }}>i</button>
  {#if open}<span class="bubble" id={uid} role="note" bind:this={bubble} style:transform="translateX({shift}px)">{@render children()}</span>{/if}
</span>

<style>
  .info { position: relative; display: inline-flex; flex: none; }
  button { position: relative; width: 18px; height: 18px; min-width: 0; min-height: 0; padding: 0; border: 1px solid var(--fg-2); border-radius: 50%; background: none; color: var(--fg-2); font: italic 600 .75rem/1 Georgia, serif; cursor: pointer; }
  button::after { content: ''; position: absolute; inset: -13px; }
  button:hover, button[aria-expanded='true'] { color: var(--fg); border-color: var(--fg); }
  button:focus-visible { outline: 2px solid var(--st-focus, #6fb0ea); outline-offset: 2px; }
  .bubble { position: absolute; z-index: 30; top: calc(100% + 8px); left: -1rem; width: min(19rem, calc(100vw - 24px)); padding: .7rem .8rem; border-radius: 6px; border: 1px solid var(--st-hair-strong); background: var(--st-surface-3, #17293a); color: var(--fg); font: .875rem/1.45 var(--st-sans, sans-serif); text-align: left; white-space: normal; box-shadow: 0 8px 24px color-mix(in srgb, var(--bg) 60%, transparent); }
</style>
