<!--
  The members of the other materials in the design desk: the timber, the composite members and the
  results of the four families, the same editors the design sheets show.
-->
<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import { deskUi } from '../../../../lib/store/design-desk-ui.svelte';
  import TimberEditor from './TimberEditor.svelte';
  import CompositeEditor from './CompositeEditor.svelte';
  import MaterialResults from './MaterialResults.svelte';

  let note = $state('');
</script>

<div class="me" data-testid="materials-editor">
  <p class="me-lead">{t('mat.lead')}</p>
  <TimberEditor />
  <CompositeEditor onsaved={(id) => (note = tp('mat.saved', { id }))} />
  <MaterialResults bind:note onpick={(id) => (deskUi.selected = id)} />
</div>

<style>
  .me { display: flex; flex-direction: column; gap: 0.6rem; font-size: 0.72rem; padding: 0.5rem; overflow: auto; }
  .me-lead { margin: 0; color: var(--st-text-2); font-size: 0.68rem; line-height: 1.35; }
</style>
