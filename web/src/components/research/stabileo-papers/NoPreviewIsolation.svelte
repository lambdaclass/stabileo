<script lang="ts">
  import NoPreviewExplorer from './NoPreviewExplorer.svelte';
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import { noPreviewIsolation } from './no-preview-isolation';
</script>

<StabileoPaperPage paper={noPreviewIsolation}>
  {#snippet explorer()}<NoPreviewExplorer />{/snippet}
</StabileoPaperPage>
