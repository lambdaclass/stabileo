<script lang="ts">
  import StonePierExplorer from './StonePierExplorer.svelte';
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import { frictionalLimitAnalysis } from './frictional-limit-analysis';
</script>

<StabileoPaperPage paper={frictionalLimitAnalysis}>
  {#snippet explorer()}<StonePierExplorer />{/snippet}
</StabileoPaperPage>
