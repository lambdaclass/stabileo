<script lang="ts">
  import RockingPhaseExplorer from './RockingPhaseExplorer.svelte';
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import { rockingOverturning } from './rocking-overturning';
</script>

<StabileoPaperPage paper={rockingOverturning}>
  {#snippet explorer()}<RockingPhaseExplorer />{/snippet}
</StabileoPaperPage>
