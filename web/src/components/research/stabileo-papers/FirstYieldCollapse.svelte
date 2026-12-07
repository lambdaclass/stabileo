<script lang="ts">
  import FirstYieldExplorer from './FirstYieldExplorer.svelte';
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import { firstYieldCollapse } from './first-yield-collapse';
</script>

<StabileoPaperPage paper={firstYieldCollapse}>
  {#snippet explorer()}<FirstYieldExplorer />{/snippet}
</StabileoPaperPage>
