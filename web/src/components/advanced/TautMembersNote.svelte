<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import { tautMembers } from '../../lib/engine/taut-members';
  import { modelStore } from '../../lib/store';
  import InfoTip from '../InfoTip.svelte';

  const n = $derived(tautMembers(modelStore));
</script>

{#if n > 0}
  <p class="taut-members" data-testid="modal-taut-members">{tp('advanced.modalTautMembers', { n })}<InfoTip text={t('advanced.modalTautMembersTip')} /></p>
{/if}

<style>
  .taut-members { margin: 0; font-size: max(0.75rem, 12px); line-height: 1.5; color: var(--st-text-2); overflow-wrap: anywhere; }
</style>
