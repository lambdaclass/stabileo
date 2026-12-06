<script lang="ts">
  import FrictionPendulumExplorer from './FrictionPendulumExplorer.svelte';
  import StabileoPaperPage from './StabileoPaperPage.svelte';
  import { frictionPendulum } from './friction-pendulum';
</script>

<StabileoPaperPage paper={frictionPendulum}>
  {#snippet explorer()}<FrictionPendulumExplorer />{/snippet}
</StabileoPaperPage>
