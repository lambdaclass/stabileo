<script lang="ts">
  /** A choice among a few, all in sight: the buttons of a segmented control. */
  let { value, options, onchange, testid }: { value: string; options: { value: string; label: string; title?: string }[]; onchange: (value: string) => void; testid?: string } = $props();
</script>

<div class="sg" role="radiogroup" data-testid={testid}>
  {#each options as o (o.value)}
    <button type="button" role="radio" aria-checked={value === o.value} class:on={value === o.value} title={o.title} onclick={() => { if (value !== o.value) onchange(o.value); }} data-value={o.value}>{o.label}</button>
  {/each}
</div>

<style>
  .sg { display: inline-flex; border: 1px solid var(--st-hair-strong); border-radius: 4px; overflow: hidden; }
  .sg button { font: inherit; font-size: 0.72rem; padding: 2px 9px; border: 0; border-right: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text-2); cursor: pointer; white-space: nowrap; }
  .sg button:last-child { border-right: 0; }
  .sg button.on { background: var(--st-accent, var(--st-surface-3)); color: var(--st-on-accent, var(--st-text)); font-weight: 600; }
  .sg button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: -2px; }
</style>
