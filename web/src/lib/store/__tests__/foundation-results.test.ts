import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as wasmSolver from '../../engine/wasm-solver';
import { modelStore, resultsStore, uiStore } from '..';
import { solvedExample } from './rc-rebar-3d-fixture';
import { foundationResults, openFootingSheet } from '../foundation-results.svelte';
import { clearSheets, designSheets } from '../rc-sheets-view.svelte';
import { rcSheetsNav } from '../rc-sheets-nav.svelte';
import { buildFootings, footingUnderRay } from '../../three/footings-3d';

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('the footings\' results', () => {
  beforeEach(async () => { clearSheets(); rcSheetsNav.take(); rcSheetsNav.clearFooting(); await solvedExample('pro-footings-isolated'); });

  it('has nothing to say before a solve', () => {
    resultsStore.clear();
    expect(foundationResults.shown).toBe(false);
  });

  it('counts each footing once the sheets designed it, and none while they are out of date', async () => {
    expect(foundationResults.counts).toEqual({ total: 9, designed: 0, ok: 0, fail: 0, none: 0 });
    await designSheets();
    expect(foundationResults.counts).toEqual({ total: 9, designed: 9, ok: 9, fail: 0, none: 0 });
    modelStore.updateFooting(1, { thickness: 0.8 });
    expect(foundationResults.counts.designed).toBe(0);
  });

  it('opens the sheet on the footing asked for, designing it first', async () => {
    await openFootingSheet(5);
    expect(uiStore.proActiveTab).toBe('rcSheets');
    expect(rcSheetsNav.pending).toBe('footing');
    expect(rcSheetsNav.footing).toBe(5);
    expect(foundationResults.rowKey(5)).toBe(`footing:n${modelStore.model.footings.get(5)!.nodeId}`);
  });
});

describe('the footings in the 3D view', () => {
  const nodes = new Map([[1, { x: 0, y: 0, z: 0 }], [2, { x: 5, y: 0, z: 0 }]]);
  const at = (id: number, nodeId: number) => ({ id, nodeId, kind: 'isolated', B: 2, L: 2, thickness: 0.5, foundingElevation: -1.5, rotationDeg: 0, eccentricityB: 0, eccentricityL: 0 }) as never;
  const colour = (g: THREE.Group, id: number) => ((g.getObjectByName(`footing:${id}`)!.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial).color.getHex();

  it('take the colour of their result, and their own where there is none', () => {
    const plain = buildFootings([at(1, 1), at(2, 2)], nodes)!;
    const read = buildFootings([at(1, 1), at(2, 2)], nodes, undefined, new Map([[1, 'ok'], [2, 'fail']]))!;
    const none = buildFootings([at(1, 1), at(2, 2)], nodes, undefined, new Map([[1, 'none']]))!;
    expect(new Set([colour(plain, 1), colour(read, 1), colour(read, 2)]).size).toBe(3);
    expect(colour(none, 1)).toBe(colour(plain, 1));
  });

  it('are found under the pointer by id', () => {
    const g = buildFootings([at(1, 1), at(2, 2)], nodes)!;
    g.updateMatrixWorld(true);
    const ray = (x: number) => new THREE.Raycaster(new THREE.Vector3(x, 0, 10), new THREE.Vector3(0, 0, -1));
    expect(footingUnderRay(ray(5), g)).toBe(2);
    expect(footingUnderRay(ray(20), g)).toBeNull();
    expect(footingUnderRay(ray(0), null)).toBeNull();
  });
});
