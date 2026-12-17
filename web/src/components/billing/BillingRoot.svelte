<script lang="ts">
  import { onMount } from 'svelte';
  import { authStore } from '../../lib/store/auth.svelte';
  import { billingStore } from '../../lib/billing/store.svelte';
  import BillingDialog from './BillingDialog.svelte';

  onMount(() => {
    void billingStore.handleLanding();
  });

  $effect(() => {
    const signedIn = authStore.isAuthenticated;
    if (!billingStore.open) return;
    if (signedIn && !billingStore.account) void billingStore.refreshAccount().catch(() => {});
    if (!signedIn && billingStore.account) billingStore.account = null;
  });
</script>

<BillingDialog />
