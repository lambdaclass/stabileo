<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { groundStudies, studyOfFootingId } from '../../../lib/store/ground-studies.svelte';
  import { groundView } from '../../../lib/store/ground-view.svelte';

  let { footingId }: { footingId: number } = $props();

  function open() {
    const study = studyOfFootingId(footingId) ?? groundStudies.addForFooting(footingId, t('ground.layer.first'));
    if (study !== null) groundView.show(study);
  }
</script>

<div>
  <button onclick={open} title={t('ground.fromFooting.hint')} data-testid="fdn-ground-study">{t('ground.fromFooting.button')}</button>
</div>

<style>
  div { margin-top: 6px; }
  button { font: inherit; cursor: pointer; padding: 1px 7px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-3); color: var(--st-text); font-size: 0.68rem; }
  button:focus-visible { outline: 2px solid var(--st-value); outline-offset: 1px; }
</style>
