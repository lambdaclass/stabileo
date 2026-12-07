<script lang="ts">
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import RareGapBucklingExplorer from './RareGapBucklingExplorer.svelte';
  import { rareGapBuckling } from './rare-gap-buckling';
</script>

<StabileoPaperPage paper={rareGapBuckling}>
  {#snippet explorer()}<RareGapBucklingExplorer />{/snippet}
</StabileoPaperPage>
