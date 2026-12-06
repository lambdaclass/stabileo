<script lang="ts">
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import PragerSyngeExplorer from './PragerSyngeExplorer.svelte';
  import { pragerSynge3d } from './prager-synge-3d';
</script>

<StabileoPaperPage paper={pragerSynge3d}>
  {#snippet explorer()}<PragerSyngeExplorer />{/snippet}
</StabileoPaperPage>
