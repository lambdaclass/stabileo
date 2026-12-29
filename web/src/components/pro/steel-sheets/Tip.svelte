<script lang="ts">
  import HelpTip from '../../HelpTip.svelte';
  import InfoTip from '../../InfoTip.svelte';

  let { text, warn = false, testid }: { text: string; warn?: boolean; testid?: string } = $props();
</script>

{#if warn}
  <HelpTip {text} delay={250}>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <span class="tip" tabindex="0" role="note" aria-label={text} data-testid={testid}>!</span>
  </HelpTip>
{:else}<InfoTip {text} {testid} />{/if}

<style>
  .tip { display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; border-radius: 50%; border: 1px solid var(--st-amber-text); color: var(--st-amber-text); font-size: 0.62rem; font-weight: 700; line-height: 1; cursor: help; flex: none; }
  .tip:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
