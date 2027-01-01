import { afterEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { EnvelopeDiagramData3D } from '../../engine/types-3d';
import { formatDiagramValue3D } from '../../engine/diagrams-3d';
import { modelStore, resultsStore, uiStore } from '../../store';
import { diagramSides } from '../../store/diagram-sides.svelte';
import { syncDiagrams3D, type ResultsSyncContext } from '../results-sync';

const written = vi.hoisted((): string[] => []);
vi.mock('../../three/selection-helpers', async (real) => ({
  ...(await real<typeof import('../../three/selection-helpers')>()),
  createTextSprite: (text: string) => { written.push(text); return new THREE.Sprite(); },
}));

afterEach(() => { vi.restoreAllMocks(); written.length = 0; uiStore.unitSystem = 'SI'; diagramSides.setInverted('momentY', false); modelStore.clear(); });

function envelopeLabels(): string[] {
  written.length = 0;
  modelStore.clear();
  const elementId = modelStore.addElement(modelStore.addNode(0, 0, 0), modelStore.addNode(5, 0, 0));
  const momentY = { kind: 'momentY', globalMax: 20, elements: [{ elementId, tPositions: [0, 0.5, 1], posValues: [2, 20, 3], negValues: [-1, -10, -6] }] } as EnvelopeDiagramData3D;
  vi.spyOn(resultsStore, 'screen', 'get').mockReturnValue({ results3D: { elementForces: [] }, diagram: 'momentY', envelopeActive: true, envelope3D: { momentY } } as unknown as typeof resultsStore.screen);
  resultsStore.showDiagramValues = true;
  syncDiagrams3D({ initialized: true, resultsParent: new THREE.Group(), diagramGroup: null, overlayDiagramGroup: null } as unknown as ResultsSyncContext);
  return [...written];
}

it.each(['SI', 'Imperial'] as const)('writes the values of a 3D envelope in %s units, inverted or not', (system) => {
  uiStore.unitSystem = system;
  const usual = envelopeLabels();
  expect(usual).toContain(formatDiagramValue3D(20, 'momentY', system));
  diagramSides.setInverted('momentY', true);
  expect(envelopeLabels()).toEqual(usual);
});

it('tells the two systems apart', () => {
  expect(formatDiagramValue3D(20, 'momentY', 'Imperial')).not.toBe(formatDiagramValue3D(20, 'momentY', 'SI'));
});
