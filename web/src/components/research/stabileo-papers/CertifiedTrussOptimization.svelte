<script lang="ts">
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import TrussBucklingExplorer from './TrussBucklingExplorer.svelte';
  import { certifiedTrussOptimization } from './certified-truss-optimization';
</script>

<StabileoPaperPage paper={certifiedTrussOptimization}>
  {#snippet explorer()}<TrussBucklingExplorer />{/snippet}
</StabileoPaperPage>
