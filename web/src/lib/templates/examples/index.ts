/**
 * The PRO examples written as model code (`model/code/format.ts`).
 *
 * Built by `scripts/build-pro-examples.ts` from their dimensions, and kept as code rather than
 * fixture JSON because the fixture loader carries neither member behaviour, releases per axis,
 * offsets nor self-weight as a case load, and these use them. They load as they are; the buildings
 * bring the load generator's settings, and the gallery writes their loads from them.
 */
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { codeToModel } from '../../model/code/format';
import { mergeCode } from '../../model/code/apply';

import { GENERATED_BUILDING_FILES } from './building-files';
export { GENERATED_BUILDING_FILES };

export const PUBLISHED_CODE_FILES = {
  'pro-plane-frame-seismic': () => import('./pro-plane-frame-seismic.stabileo.txt?raw'),
  'pro-rc-frame-area-loads': () => import('./pro-rc-frame-area-loads.stabileo.txt?raw'),
  'pro-steel-building-slabs': () => import('./pro-steel-building-slabs.stabileo.txt?raw'),
  'pro-simple-shed': () => import('./pro-simple-shed.stabileo.txt?raw'),
  'pro-concrete-wall-storehouse': () => import('./pro-concrete-wall-storehouse.stabileo.txt?raw'),
  'pro-crane-hangar': () => import('./pro-crane-hangar.stabileo.txt?raw'),
  'pro-two-crane-shed': () => import('./pro-two-crane-shed.stabileo.txt?raw'),
  'pro-four-span-shed': () => import('./pro-four-span-shed.stabileo.txt?raw'),
  'pro-aircraft-hangar': () => import('./pro-aircraft-hangar.stabileo.txt?raw'),
  'pro-guyed-tower': () => import('./pro-guyed-tower.stabileo.txt?raw'),
  'pro-bridge-pratt-through': () => import('./pro-bridge-pratt-through.stabileo.txt?raw'),
  'pro-bridge-warren-deck': () => import('./pro-bridge-warren-deck.stabileo.txt?raw'),
  'pro-bridge-k-truss': () => import('./pro-bridge-k-truss.stabileo.txt?raw'),
  'pro-bridge-baltimore': () => import('./pro-bridge-baltimore.stabileo.txt?raw'),
  'pro-bridge-parker': () => import('./pro-bridge-parker.stabileo.txt?raw'),
  'pro-bridge-rail-continuous': () => import('./pro-bridge-rail-continuous.stabileo.txt?raw'),
  'pro-pedestrian-truss-bridge': () => import('./pro-pedestrian-truss-bridge.stabileo.txt?raw'),
  'pro-arch-rc-deck': () => import('./pro-arch-rc-deck.stabileo.txt?raw'),
  'pro-arch-bowstring': () => import('./pro-arch-bowstring.stabileo.txt?raw'),
  'pro-arch-network': () => import('./pro-arch-network.stabileo.txt?raw'),
  'pro-arch-steel-deck': () => import('./pro-arch-steel-deck.stabileo.txt?raw'),
  'pro-arch-mid-deck': () => import('./pro-arch-mid-deck.stabileo.txt?raw'),
  'pro-arch-basket-handle': () => import('./pro-arch-basket-handle.stabileo.txt?raw'),
  'pro-arch-one-side': () => import('./pro-arch-one-side.stabileo.txt?raw'),
  'pro-arch-inclined-footbridge': () => import('./pro-arch-inclined-footbridge.stabileo.txt?raw'),
  'pro-girder-pretensioned': () => import('./pro-girder-pretensioned.stabileo.txt?raw'),
  'pro-girder-continuous': () => import('./pro-girder-continuous.stabileo.txt?raw'),
  'pro-box-post-tensioned': () => import('./pro-box-post-tensioned.stabileo.txt?raw'),
  'pro-box-curved': () => import('./pro-box-curved.stabileo.txt?raw'),
  'pro-balanced-cantilever': () => import('./pro-balanced-cantilever.stabileo.txt?raw'),
  'pro-slab-on-piles': () => import('./pro-slab-on-piles.stabileo.txt?raw'),
  'pro-integral-bridge': () => import('./pro-integral-bridge.stabileo.txt?raw'),
  'pro-stayed-semifan-h': () => import('./pro-stayed-semifan-h.stabileo.txt?raw'),
  'pro-stayed-single-pylon': () => import('./pro-stayed-single-pylon.stabileo.txt?raw'),
  'pro-stayed-harp': () => import('./pro-stayed-harp.stabileo.txt?raw'),
  'pro-stayed-fan': () => import('./pro-stayed-fan.stabileo.txt?raw'),
  'pro-stayed-a-pylon': () => import('./pro-stayed-a-pylon.stabileo.txt?raw'),
  'pro-stayed-y-pylon': () => import('./pro-stayed-y-pylon.stabileo.txt?raw'),
  'pro-stayed-inclined-pylon': () => import('./pro-stayed-inclined-pylon.stabileo.txt?raw'),
  'pro-extradosed': () => import('./pro-extradosed.stabileo.txt?raw'),
  'pro-suspension-three-span': () => import('./pro-suspension-three-span.stabileo.txt?raw'),
  'pro-suspension-self-anchored': () => import('./pro-suspension-self-anchored.stabileo.txt?raw'),
  'pro-footings-isolated': () => import('./pro-footings-isolated.stabileo.txt?raw'),
  'pro-footings-strap-combined': () => import('./pro-footings-strap-combined.stabileo.txt?raw'),
  'pro-pile-cap-four': () => import('./pro-pile-cap-four.stabileo.txt?raw'),
  'pro-pile-group-lateral': () => import('./pro-pile-group-lateral.stabileo.txt?raw'),
  'pro-wind-turbine-footing': () => import('./pro-wind-turbine-footing.stabileo.txt?raw'),
  'pro-machine-foundation': () => import('./pro-machine-foundation.stabileo.txt?raw'),
  'pro-slab-on-grade': () => import('./pro-slab-on-grade.stabileo.txt?raw'),
  'pro-cantilever-wall': () => import('./pro-cantilever-wall.stabileo.txt?raw'),
  'pro-counterfort-wall': () => import('./pro-counterfort-wall.stabileo.txt?raw'),
  'pro-anchored-sheet-pile': () => import('./pro-anchored-sheet-pile.stabileo.txt?raw'),
  'pro-strutted-diaphragm-wall': () => import('./pro-strutted-diaphragm-wall.stabileo.txt?raw'),
  'pro-buried-tank': () => import('./pro-buried-tank.stabileo.txt?raw'),
  'pro-bridge-abutment': () => import('./pro-bridge-abutment.stabileo.txt?raw'),
  'pro-euler-column': () => import('./pro-euler-column.stabileo.txt?raw'),
  'pro-cable-net-saddle': () => import('./pro-cable-net-saddle.stabileo.txt?raw'),
  'pro-hanging-roof': () => import('./pro-hanging-roof.stabileo.txt?raw'),
  'pro-cable-wheel': () => import('./pro-cable-wheel.stabileo.txt?raw'),
  'pro-stadium-cable-ring': () => import('./pro-stadium-cable-ring.stabileo.txt?raw'),
  'pro-geiger-dome': () => import('./pro-geiger-dome.stabileo.txt?raw'),
  'pro-tensegrity-tower': () => import('./pro-tensegrity-tower.stabileo.txt?raw'),
  'pro-full-stadium': () => import('./pro-full-stadium.stabileo.txt?raw'),
  'pro-grandstand-truss-roof': () => import('./pro-grandstand-truss-roof.stabileo.txt?raw'),
  'pro-racecourse-stand': () => import('./pro-racecourse-stand.stabileo.txt?raw'),
  'pro-retractable-roof': () => import('./pro-retractable-roof.stabileo.txt?raw'),
  'pro-giant-wheel': () => import('./pro-giant-wheel.stabileo.txt?raw'),
  'pro-roller-coaster': () => import('./pro-roller-coaster.stabileo.txt?raw'),
  'pro-velodrome': () => import('./pro-velodrome.stabileo.txt?raw'),
  'pro-timber-roof-truss': () => import('./pro-timber-roof-truss.stabileo.txt?raw'),
  'pro-glulam-portal': () => import('./pro-glulam-portal.stabileo.txt?raw'),
  'pro-glulam-arches': () => import('./pro-glulam-arches.stabileo.txt?raw'),
  'pro-timber-frame-house': () => import('./pro-timber-frame-house.stabileo.txt?raw'),
  'pro-clt-tower': () => import('./pro-clt-tower.stabileo.txt?raw'),
  'pro-timber-gridshell': () => import('./pro-timber-gridshell.stabileo.txt?raw'),
  'pro-confined-masonry-house': () => import('./pro-confined-masonry-house.stabileo.txt?raw'),
  'pro-bearing-masonry': () => import('./pro-bearing-masonry.stabileo.txt?raw'),
  'pro-catalan-vault': () => import('./pro-catalan-vault.stabileo.txt?raw'),
  'pro-clad-rack': () => import('./pro-clad-rack.stabileo.txt?raw'),
  'pro-rect-tank': () => import('./pro-rect-tank.stabileo.txt?raw'),
  'pro-folded-plates': () => import('./pro-folded-plates.stabileo.txt?raw'),
  'pro-skybridge': () => import('./pro-skybridge.stabileo.txt?raw'),
} as const;

export const CODE_EXAMPLES = { ...PUBLISHED_CODE_FILES, ...GENERATED_BUILDING_FILES };

export type CodeExampleId = keyof typeof CODE_EXAMPLES;

function offeredCodeFile(id: CodeExampleId) {
  const file = CODE_EXAMPLES[id];
  if (!file) throw new RangeError(id);
  return file;
}

export async function codeExampleText(id: CodeExampleId): Promise<string> {
  return (await offeredCodeFile(id)()).default;
}

/** Replace the open model with a model-code example, as one undo step. */
export async function loadCodeExample(id: CodeExampleId, codeFile = offeredCodeFile(id)): Promise<boolean> {
  return loadCodeFile(id, codeFile);
}

export async function loadCodeFile(id: string, codeFile: () => Promise<{ default: string }>): Promise<boolean> {
  const epoch = modelStore.loadEpoch;
  const install = await stageCodeFile(id, codeFile);
  if (modelStore.loadEpoch !== epoch) return false;
  install();
  return true;
}

export async function stageCodeFile(id: string, codeFile: () => Promise<{ default: string }>): Promise<() => void> {
  const parsed = codeToModel((await codeFile()).default);
  const code = parsed.snapshot;
  if (!code) {
    throw new Error(`${id}: ${parsed.errors.map((e) => `line ${e.line}: ${e.message}`).join('; ')}`);
  }
  return () => installCode(code);
}

function installCode(code: NonNullable<ReturnType<typeof codeToModel>['snapshot']>): void {
  modelStore.clear();
  const base = modelStore.snapshot();
  const { snapshot } = mergeCode(base, code);
  // An example states no job of its own: the one stated for this project stays.
  snapshot.projectInfo ??= base.projectInfo;
  modelStore.batch(() => modelStore.restore(snapshot));
  modelStore.refreshCanonicalSections();
  uiStore.useNative3DPresentation();
}
