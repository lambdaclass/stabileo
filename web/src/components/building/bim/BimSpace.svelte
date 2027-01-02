<script lang="ts">
  import type { BuildingElement } from '../../../lib/building/building';
  import { steelLook, ALL } from '../../../lib/building/steel/look';
  import { buildSteel } from '../../../lib/building/steel/model';
  import { bimUi } from '../../../lib/building/ui.svelte';
  import { t } from '../../../lib/i18n';
  import { steelClashes } from '../../../lib/building/steel/clash';
  import SteelPanel from './SteelPanel.svelte';
  import BuildingSpace from '../BuildingSpace.svelte';

  interface Props { elements: readonly BuildingElement[]; paint?: (uid: string) => string | undefined; faint?: (uid: string) => boolean }
  let { elements, paint, faint }: Props = $props();
  let space = $state<BuildingSpace>();

  const built = $derived(bimUi.steel.on ? buildSteel() : null), some = $derived(!!built && built.bars.size > 0);
  const members = $derived(new Set(built ? [...built.bars.values()].flatMap((b) => b.elements) : []));
  const rest = $derived(elements.filter((e) => !(some && e.piece?.elements.length && e.piece.elements.every((id) => members.has(id))) && !(some && bimUi.steel.alone)));
  const laid = $derived(new Set(built?.joints.filter((j) => j.kind === 'seat').flatMap((j) => j.bars) ?? []));
  const look = $derived(steelLook({ colours: bimUi.steel.colours, picked: bimUi.steel.picked, laid }));
  const clashes = $derived(some && bimUi.steel.list ? steelClashes(built!) : []);
  const steel = $derived(some ? { model: built!, look, shown: ALL } : null);
</script>

<BuildingSpace bind:this={space} elements={rest} selected={bimUi.selected} frame="bim" {paint} {faint} {steel} onsteel={(id) => { bimUi.steel.picked = id; if (id) { bimUi.pick([]); bimUi.steel.list = true; } }} label={t('bim.view.space')} onpick={(uid, add) => { if (!uid) bimUi.pick([]); else if (add) bimUi.toggle(uid); else bimUi.pick([uid]); }} />
{#if some && bimUi.steel.list}<SteelPanel model={built!} {clashes} onshow={(at, r, side) => space?.look(at, r, side)} onclose={() => { bimUi.steel.list = false; bimUi.steel.picked = ''; }} />{/if}
