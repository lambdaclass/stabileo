<script lang="ts">
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import PowerLawDampingExplorer from './PowerLawDampingExplorer.svelte';
  import { worstCaseSeismicEnergy } from './worst-case-seismic-energy';
</script>

<StabileoPaperPage paper={worstCaseSeismicEnergy}>
  {#snippet explorer()}<PowerLawDampingExplorer />{/snippet}
</StabileoPaperPage>
