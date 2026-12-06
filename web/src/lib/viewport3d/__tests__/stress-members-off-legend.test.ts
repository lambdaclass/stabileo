import { afterEach, expect, it } from 'vitest';
import * as THREE from 'three';
import { modelStore, resultsStore } from '../../store';
import { syncColorMap3D, type ResultsSyncContext } from '../results-sync';

afterEach(() => { resultsStore.clear(); modelStore.clear(); });

it('drops the members’ stress scale when members are left out of the stress view', () => {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
  modelStore.addElement(a, b);
  resultsStore.setResults3D({ displacements: [], reactions: [], elementForces: [] } as never);
  resultsStore.diagramType = 'colorMap';
  resultsStore.colorMapKind = 'stress';
  resultsStore.stressShowMembers = false;
  resultsStore.stressShowShells = false;
  resultsStore.setColourScale({ max: 12.8, unit: 'MPa', source: 'colorMap:vonMises' });
  const ctx = {
    initialized: true, resultsParent: new THREE.Group(), scene: new THREE.Scene(),
    elementGroups: new Map(), shellGroups: new Map(), shellOverlayGroup: null,
    elementsBatched: { ids: () => [], setBaseColor: () => {}, flush: () => {} },
  } as unknown as ResultsSyncContext;
  syncColorMap3D(ctx);
  expect(resultsStore.colourScale).toBeNull();
});
