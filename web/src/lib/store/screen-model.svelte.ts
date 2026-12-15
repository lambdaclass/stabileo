import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { plainDeepCopy } from '../utils/plain-deep-copy';
import type { ScreenModel } from './screen-hold.svelte';

import { solvableStructure } from '../engine/member-behaviour';
import type { ModelData } from '../engine/solver-service';
import { capturePlaneLoads } from './displayed-loads-2d';

const current = $derived.by((): ScreenModel => {
  void modelStore.modelVersion;
  const nodes = new Map([...modelStore.nodes].map(([id, node]) => [id, { ...node }]));
  const elements = new Map([...modelStore.elements].map(([id, e]) => [id, {
    id, type: e.type, nodeI: e.nodeI, nodeJ: e.nodeJ, materialId: e.materialId, sectionId: e.sectionId,
    releaseI: { ...e.releaseI }, releaseJ: { ...e.releaseJ },
  }]));
  const loads = modelStore.loads.map((load) => plainDeepCopy(load));
  const sections = new Map([...modelStore.sections].map(([id, section]) => [id, plainDeepCopy(section)]));
  const materials = new Map([...modelStore.materials].map(([id, material]) => [id, plainDeepCopy(material)]));
  const space = uiStore.is3DWorkspace;
  const shellCollections = space && ['plates', 'quads', 'quad9s', 'solidShells', 'curvedShells'].map(key => {
    const collection = Reflect.get(modelStore.model, key);
    return collection instanceof Map ? [...collection] : collection;
  });
  const geometry = JSON.stringify([
    uiStore.analysisMode, uiStore.drawPlane2D, [...nodes], [...modelStore.supports],
    [...modelStore.elements.values()].map(e => [e.id, e.type, e.nodeI, e.nodeJ, e.offset, e.rollAngle, e.localYx, e.localYy, e.localYz]),
    space && [uiStore.viewportPresentation3D, uiStore.axisConvention3D, shellCollections,
      [...elements], [...sections], [...materials], loads],
  ]);
  const structure = space ? solvableStructure(modelStore.model as unknown as ModelData) : modelStore.model;
  const responseRows = {
    members: [...elements.keys()], nodes: [...structure.nodes.keys()],
    supports: [...structure.supports.values()].map(s => s.nodeId),
  };
  return { geometry, responseRows, nodes, elements, sections, materials, loads, planeLoads: space ? undefined : capturePlaneLoads(loads) };
});

export const screenModel = () => current;
