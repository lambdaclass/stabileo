<!--
  The members of the other materials in the design desk: the timber, the composite members and the
  results of the four families, the same editors the design sheets show.
-->
<script lang="ts">
  import InfoTip from '../../../InfoTip.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import { deskUi } from '../../../../lib/store/design-desk-ui.svelte';
  import TimberEditor from './TimberEditor.svelte';
  import CompositeEditor from './CompositeEditor.svelte';
  import MaterialResults from './MaterialResults.svelte';

  let note = $state('');
</script>

<div class="me" data-testid="materials-editor">
  <h4 class="pk-title">{t('desk.tab.materials')}<InfoTip text={t('mat.lead')} /></h4>
  <TimberEditor />
  <CompositeEditor onsaved={(id) => (note = tp('mat.saved', { id }))} />
  <MaterialResults bind:note onpick={(id) => (deskUi.selected = id)} />
</div>

<style>
  .me { display: flex; flex-direction: column; gap: 0.6rem; font-size: 0.72rem; padding: 0.5rem; overflow: auto; }
</style>
