<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { authStore } from '../../lib/store/auth.svelte';
  import { billingStore } from '../../lib/billing/store.svelte';
  import BillingDialog from './BillingDialog.svelte';

  onMount(() => {
    void billingStore.handleLanding();
  });

  $effect(() => {
    if (billingStore.open) return billingStore.watch();
  });

  $effect(() => {
    const id = authStore.account?.id ?? null;
    untrack(() => billingStore.forOwner(id));
  });

  $effect(() => {
    if (!authStore.isAuthenticated) return;
    untrack(() => {
      const tab = billingStore.takeIntent();
      if (tab) billingStore.show(tab);
    });
  });

  $effect(() => {
    const signedIn = authStore.isAuthenticated;
    if (!billingStore.open) return;
    if (signedIn && !billingStore.account) void billingStore.refreshAccount().catch(() => {});
    if (!signedIn && billingStore.account) billingStore.account = null;
  });
</script>

<BillingDialog />
