<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { jointStudies } from '../../../lib/store/joint-studies.svelte';
  import { jointView } from '../../../lib/store/joint-view.svelte';

  let { nodeId, elementIds }: { nodeId: number; elementIds: readonly number[] } = $props();

  function study() {
    const id = jointStudies.ofNode(nodeId)?.id ?? jointStudies.addFromModel([{ nodeId, elementIds }], (node) => tp('jointStudy.fromNode', { node }))[0];
    if (id !== undefined) jointView.show(id);
  }
</script>

<button onclick={study} title={t('jointStudy.fromDesign.hint')} data-testid="joint-fe-open">{t('jointStudy.fromDesign')}</button>

<style>
  button { margin: 6px 0; font: inherit; font-size: 0.74rem; padding: 4px 10px; border: 1px solid var(--st-accent); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
</style>
