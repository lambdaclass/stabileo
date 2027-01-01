<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import { modelStore } from '../../lib/store';
  import { caseNameOf, combinationNameOf } from '../../lib/axes/case-names';
  import { showViewed, type ViewedResults } from '../../lib/ai/results-view';

  let { read }: { read: ViewedResults } = $props();

  /** What was read keeps the model's name; it is shown under the one it goes by, while the model still has it. */
  const name = $derived.by(() => {
    const kept: ReadonlyArray<{ id: number; name: string }> = read.kind === 'combination' ? modelStore.model.combinations : modelStore.model.loadCases;
    const same = read.id !== null && kept.some((c) => c.id === read.id && c.name === read.name);
    const shown = same ? (read.kind === 'combination' ? combinationNameOf(read.id!) : caseNameOf(read.id!)) : undefined;
    return shown ?? read.name ?? `#${read.id ?? 1}`;
  });
  const what = $derived(
    read.kind === 'case' ? tp('ai.read.case', { name })
      : read.kind === 'combination' ? tp('ai.read.combination', { name })
      : read.kind === 'envelope' ? tp('ai.read.envelope', { n: read.count })
      : tp('ai.read.sum', { n: read.count }),
  );
  const current = $derived(read.modelRevision === modelStore.modelVersion);
</script>

<p class="read-from" data-testid="ai-read-from">
  <span>{tp('ai.read.from', { what, rev: read.modelRevision })}</span>
  {#if current}
    <button type="button" class="show" onclick={() => showViewed(read)} data-testid="ai-read-show">{t('ai.check.show')}</button>
  {:else}
    <span class="older" data-testid="ai-read-older">{t('ai.read.older')}</span>
  {/if}
</p>

<style>
  .read-from {
    margin: 4px 0 0;
    font-size: 0.72rem;
    color: var(--st-text-3);
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: baseline;
  }
  .show {
    background: none;
    border: 0;
    padding: 0;
    font: inherit;
    color: var(--st-text-2);
    text-decoration: underline;
    cursor: pointer;
  }
  .older {
    color: var(--st-text-2);
  }
</style>
