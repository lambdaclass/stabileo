<script lang="ts">
  import { worstState } from '../../../lib/rc-sheets/interaction';
  import { pierInteraction } from '../../../lib/rc-sheets/interaction-view';
  import type { WallRow } from '../../../lib/rc-sheets/wall-row';
  import RcInteraction from './RcInteraction.svelte';

  let { walls }: { walls: readonly WallRow[] } = $props();
  const source = $derived(pierInteraction(walls));
  let picked = $state<number | null>(null);
  const chosen = $derived(source ? (picked !== null && source.combos[picked] ? picked : worstState(source.combos.map((c) => c.state))) : -1);
</script>

{#if source && chosen >= 0}<RcInteraction {source} selected={chosen} onpick={(at) => (picked = at)} />{/if}
