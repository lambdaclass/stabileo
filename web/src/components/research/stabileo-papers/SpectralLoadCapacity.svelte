<script lang="ts">
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import SpectralSensorsExplorer from './SpectralSensorsExplorer.svelte';
  import { spectralLoadCapacity } from './spectral-load-capacity';
</script>

<StabileoPaperPage paper={spectralLoadCapacity}>
  {#snippet explorer()}<SpectralSensorsExplorer />{/snippet}
</StabileoPaperPage>
