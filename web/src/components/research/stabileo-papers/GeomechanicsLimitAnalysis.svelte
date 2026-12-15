<script lang="ts">
  import DavisSoilExplorer from './DavisSoilExplorer.svelte';
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import { geomechanicsLimitAnalysis } from './geomechanics-limit-analysis';
</script>

<StabileoPaperPage paper={geomechanicsLimitAnalysis}>
  {#snippet explorer()}<DavisSoilExplorer />{/snippet}
</StabileoPaperPage>
