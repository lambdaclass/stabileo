<script lang="ts">
  /**
   * The elements a step of the Building panel has drawn, as a list that folds: its heading says
   * what and how many, and each element below is a fold of its own (`ElementItem.svelte`).
   */
  import type { Snippet } from 'svelte';

  let { title, count, testid, open = true, children, foot }: { title: string; count: number; testid: string; open?: boolean; children: Snippet; foot?: Snippet } = $props();
</script>

{#if count > 0}
  <details class="pk-card el" {open} data-testid={testid}>
    <summary class="el-head"><span class="pk-heading">{title}</span><span class="el-n">{count}</span></summary>
    <div class="el-body">{@render children()}</div>
    {#if foot}{@render foot()}{/if}
  </details>
{/if}

<style>
  .el { padding-bottom: 6px; }
  .el-head { display: flex; align-items: center; gap: 6px; cursor: pointer; list-style: none; }
  .el-head::-webkit-details-marker { display: none; }
  .el-head::before { content: '▸'; color: var(--st-text-3); font-size: 0.74rem; width: 0.8em; }
  .el[open] > .el-head::before { content: '▾'; }
  .el-head :global(.pk-heading) { margin: 0; }
  .el-n { margin-left: auto; font-size: 0.74rem; color: var(--st-text-3); background: var(--st-surface-2); border-radius: 8px; padding: 0 6px; }
  .el-body { display: flex; flex-direction: column; margin-top: 4px; }
</style>
