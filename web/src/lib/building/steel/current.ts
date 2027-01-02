import { jointCode } from '../../store/steel-demand-basis';
import { resolveConcreteProperties } from '../../store/concrete-properties';
import { modelStore } from '../../store/model.svelte';
import { forces } from './design';
import { buildSteel } from './model';
import type { SteelModel } from './types';

let held: { key: unknown[]; value: SteelModel } | null = null;
/** The steel of the model as it is built, made again only when what it is made from has changed. */
export function currentSteel(): SteelModel {
  const key = [modelStore.modelVersion, modelStore.nodes, modelStore.elements, modelStore.sections, modelStore.materials, modelStore.supports, modelStore.model.jointDesigns, forces(), jointCode(), resolveConcreteProperties().fc];
  if (!held || held.key.some((v, i) => v !== key[i])) held = { key, value: buildSteel() };
  return held.value;
}
