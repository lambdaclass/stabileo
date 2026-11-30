<script lang="ts">
  import { theme } from '../lib/store/theme.svelte';

  let { toLight, toDark, class: cls = '' }: { toLight: string; toDark: string; class?: string } = $props();
  const label = $derived(theme.light ? toDark : toLight);
</script>

<button
  class="theme-toggle {cls}"
  class:light={theme.light}
  onclick={() => theme.toggle()}
  title={label}
  aria-label={label}
  aria-pressed={theme.light}
  data-testid="theme-toggle"
><svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><circle cx="10" cy="10" r="7.25" fill="none" stroke="currentColor" stroke-width="1.5" /><path class="half" d="M10 2.75a7.25 7.25 0 0 1 0 14.5z" fill="currentColor" /></svg></button>

<style>
  .theme-toggle {
    width: 30px;
    height: 30px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--st-radius, 4px);
    color: var(--theme-toggle-fg, inherit);
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
  }
  .theme-toggle:hover { color: var(--theme-toggle-hover, var(--theme-toggle-fg, inherit)); background: color-mix(in srgb, currentColor 12%, transparent); }
  .theme-toggle:focus-visible { outline: 2px solid var(--st-focus, currentColor); outline-offset: 1px; }
  .half { transform-origin: 10px 10px; transition: transform 0.3s ease; }
  .light .half { transform: rotate(180deg); }
  @media (prefers-reduced-motion: reduce) { .half, .theme-toggle { transition: none; } }
</style>
