<script lang="ts">
  import LegendreExplorer from './LegendreExplorer.svelte';
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import { legendreShearEnvelopes } from './legendre-shear-envelopes';
</script>

<StabileoPaperPage paper={legendreShearEnvelopes}>
  {#snippet explorer()}<LegendreExplorer />{/snippet}
</StabileoPaperPage>
