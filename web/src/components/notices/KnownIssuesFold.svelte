<script lang="ts">
  import { tp } from '../../lib/i18n';
  let { messages, testid = 'known-issues-fold' }: { messages: readonly string[]; testid?: string } = $props();
</script>

{#if messages.length}
  <div class="kif" role="alert" data-testid={testid}>
    <details>
      <summary><span class="kif-dot" aria-hidden="true"></span>{tp('results.knownIssuesFold', { n: messages.length })}</summary>
      {#each messages as message}<p>{message}</p>{/each}
    </details>
  </div>
{/if}

<style>
  .kif { margin: 0 0 8px; }
  .kif summary { display: flex; align-items: center; gap: 6px; cursor: pointer; font-size: 0.75rem; color: var(--st-warn); list-style: none; }
  .kif summary::-webkit-details-marker { display: none; }
  .kif summary::after { content: '▸'; color: var(--st-text-3); }
  .kif details[open] summary::after { content: '▾'; }
  .kif-dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--st-warn); }
  .kif p { margin: 6px 0 0; padding-left: 13px; font-size: 0.75rem; line-height: 1.45; color: var(--st-text-2); }
</style>
