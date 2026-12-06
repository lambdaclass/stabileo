<script lang="ts">
  import PoundingExplorer from './PoundingExplorer.svelte';
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import { inelasticPounding } from './inelastic-pounding';
</script>

<StabileoPaperPage paper={inelasticPounding}>
  {#snippet explorer()}<PoundingExplorer />{/snippet}
</StabileoPaperPage>
