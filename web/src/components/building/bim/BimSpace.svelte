<script lang="ts">
  import { tick } from 'svelte';
  import type { BuildingElement } from '../../../lib/building/building';
  import { currentNetwork } from '../../../lib/building/network/current';
  import { currentBuilding } from '../../../lib/building/project';
  import { cutBy, type CutWay } from '../../../lib/building/space/cut';
  import { ALL_SHOWN, goneWith, grown, isShown, withItsOwn } from '../../../lib/building/space/seen';
  import { steelLook, ALL } from '../../../lib/building/steel/look';
  import type { SteelLook } from '../../../lib/building/steel/mesh';
  import { currentSteel } from '../../../lib/building/steel/current';
  import type { SteelJoint } from '../../../lib/building/steel/types';
  import { boundsOf, type Vec3 } from '../../../lib/building/solids';
  import { bimUi } from '../../../lib/building/ui.svelte';
  import { t } from '../../../lib/i18n';
  import { steelClashes } from '../../../lib/building/steel/clash';
  import SpaceBar from './SpaceBar.svelte';
  import SteelPanel from './SteelPanel.svelte';
  import BuildingSpace from '../BuildingSpace.svelte';

  interface Props { elements: readonly BuildingElement[]; paint?: (uid: string) => string | undefined; faint?: (uid: string) => boolean }
  let { elements, paint, faint }: Props = $props();
  let space = $state<BuildingSpace>();

  const tools = bimUi.space, showing = $derived(tools.showing);
  const built = $derived(bimUi.steel.on ? currentSteel() : null), some = $derived(!!built && built.bars.size > 0);
  const members = $derived(new Set(built ? [...built.bars.values()].flatMap((b) => b.elements) : []));
  const whole = $derived(elements.filter((e) => !(some && e.piece?.elements.length && e.piece.elements.every((id) => members.has(id))) && !(some && bimUi.steel.alone)));
  const rest = $derived(showing === ALL_SHOWN ? whole : whole.filter((e) => isShown(showing, e.uid)));
  const laid = $derived(new Set(built?.joints.filter((j) => j.kind === 'seat').flatMap((j) => j.bars) ?? []));
  const shown = $derived(showing === ALL_SHOWN ? ALL : (j: SteelJoint) => isShown(showing, j.id));
  const look = $derived.by((): SteelLook => { const l = steelLook({ colours: bimUi.steel.colours, picked: bimUi.steel.picked, laid }); return showing === ALL_SHOWN ? l : { bar: (b) => (isShown(showing, b.id) ? l.bar(b) : null), joint: (j) => (isShown(showing, j.id) ? l.joint(j) : null) }; });
  const clashes = $derived(some && bimUi.steel.list ? steelClashes(built!) : []);
  const runs = $derived(some && bimUi.steel.list ? currentNetwork().meetings.filter((m) => m.what === 'joint') : []);
  const steel = $derived(some ? { model: built!, look, shown } : null);
  const chosen = $derived([...bimUi.selected, ...(some && bimUi.steel.picked ? [bimUi.steel.picked] : [])]);

  $effect(() => { const aim = bimUi.steel.aim; if (aim && space && steel) { bimUi.steel.aim = undefined; void tick().then(() => space?.look(aim.at, 0.8, aim.side)); } });

  const model = () => (some ? built : null);
  const clear = () => { bimUi.pick([]); bimUi.steel.picked = ''; };
  export async function alone(): Promise<void> { if (!chosen.length) return; tools.showing = { only: withItsOwn(chosen, model()), hidden: new Set() }; await tick(); space?.fit(); }
  export function hide(): void { if (!chosen.length) return; tools.showing = { only: showing.only, hidden: goneWith(chosen, showing.hidden, model()) }; clear(); }
  export async function grow(): Promise<void> { if (!showing.only) return; tools.showing = { only: grown(showing.only, whole, model()), hidden: showing.hidden }; await tick(); space?.fit(); }
  export const all = (): void => { tools.showing = ALL_SHOWN; };

  /** Where a cut is put: through what is chosen, else through the middle, and by level at the height a plan is cut. */
  function cut(way: CutWay): void {
    const box = space?.extent();
    if (!box) return;
    const solid = boundsOf(whole.filter((e) => bimUi.selected.has(e.uid)).flatMap((e) => e.solids)), joint = built?.joints.find((j) => j.id === bimUi.steel.picked), bar = built?.bars.get(bimUi.steel.picked);
    const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], on = joint?.at ?? (bar ? mid(bar.a, bar.b) : solid ? mid(solid.min, solid.max) : null), m = mid(box.min, box.max), z = (currentBuilding().levels.find((l) => l.id === bimUi.levelId)?.z ?? box.min[2]) + 1.2;
    tools.addCut(cutBy(way, on ?? [m[0], m[1], z > box.min[2] && z < box.max[2] ? z : m[2]], box, space!.eye()));
  }
</script>

<div class="holder">
  <BuildingSpace bind:this={space} elements={rest} selected={bimUi.selected} frame="bim" {paint} {faint} {steel} {tools} levels={currentBuilding().levels.map((l) => l.z)} onsteel={(id) => { bimUi.steel.picked = id; if (id) { bimUi.pick([]); bimUi.steel.list = true; } }} label={t('bim.view.space')} onpick={(uid, add) => { if (!uid) bimUi.pick([]); else if (add) bimUi.toggle(uid); else bimUi.pick([uid]); }} />
  <SpaceBar {tools} extent={() => space?.extent() ?? null} oncut={cut} onclimb={(up) => space?.climb(up)} onall={all} />
</div>
{#if some && bimUi.steel.list && !tools.walker}<SteelPanel model={built!} {clashes} {runs} onshow={(at, r, side) => space?.look(at, r, side)} onclose={() => { bimUi.steel.list = false; bimUi.steel.picked = ''; }} />{/if}

<style>.holder { position: relative; flex: 1; min-width: 0; min-height: 0; display: flex; }</style>
