<script lang="ts">
  import { uiStore } from '../../../lib/store';
  import { offerJointReview } from '../../../lib/store/joint-review.svelte';
  import { onGlobalSolveDone } from '../../../lib/engine/live-calc';

  $effect(() => {
    onGlobalSolveDone(() => { if (uiStore.analysisMode === 'pro') offerJointReview(); });
    return () => onGlobalSolveDone(null);
  });
</script>
