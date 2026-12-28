<script lang="ts">
  import { chosenAt, pierInteraction, type Picked } from '../../../lib/rc-sheets/interaction-view';
  import type { WallRow } from '../../../lib/rc-sheets/wall-row';
  import RcInteraction from './RcInteraction.svelte';

  let { walls }: { walls: readonly WallRow[] } = $props();
  const source = $derived(pierInteraction(walls));
  let picked = $state.raw<Picked | null>(null);
  const chosen = $derived(source ? chosenAt(source, picked) : -1);
</script>

{#if source && chosen >= 0}<RcInteraction {source} selected={chosen} onpick={(at) => (picked = { at, combo: source.combos[at]?.combo ?? '' })} />{/if}
