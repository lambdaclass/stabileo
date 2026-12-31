<script lang="ts">
  import { i18n } from '../lib/i18n';
  import { adminAuth } from './admin-auth.svelte';
  import { fillCopy } from './autoresearch-copy';
  import { limitCopy } from './limit-copy';

  let { minutes }: { minutes: number } = $props();
  const copy = $derived(limitCopy(i18n.locale));
</script>

<div class="sia" data-testid="admin-limit-reauth">
  <p>{fillCopy(copy.recent, { n: minutes })}</p>
  <button type="button" class="ins-btn" onclick={() => adminAuth.logout()} data-testid="admin-limit-sign-in">{copy.signIn}</button>
</div>

<style>
  .sia { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
  .sia p { flex: 1 1 220px; margin: 0; font-size: 0.8rem; line-height: 1.5; color: var(--st-text); }
</style>
