<script lang="ts">
  import SeismicSeparationExplorer from './SeismicSeparationExplorer.svelte';
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import { seismicSeparation } from './seismic-separation';
</script>

<StabileoPaperPage paper={seismicSeparation}>
  {#snippet explorer()}<SeismicSeparationExplorer />{/snippet}
</StabileoPaperPage>
