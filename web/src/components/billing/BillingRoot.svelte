<script lang="ts">
  import { onMount } from 'svelte';
  import { billingStore } from '../../lib/billing/store.svelte';
  import BillingDialog from './BillingDialog.svelte';

  onMount(() => {
    void billingStore.handleLanding();
  });
</script>

<BillingDialog />
