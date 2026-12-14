<script lang="ts">
  import HelpTip from '../../HelpTip.svelte';

  let { text, warn = false, testid }: { text: string; warn?: boolean; testid?: string } = $props();
</script>

<HelpTip {text} delay={250}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <span class="tip" class:warn tabindex="0" role="note" aria-label={text} data-testid={testid}>{warn ? '!' : '?'}</span>
</HelpTip>

<style>
  .tip { display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; border-radius: 50%; border: 1px solid var(--st-hair-strong); color: var(--st-text-3); font-size: 0.6rem; font-weight: 700; line-height: 1; cursor: help; flex: none; }
  .tip.warn { border-color: var(--st-amber-text); color: var(--st-amber-text); }
  .tip:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
