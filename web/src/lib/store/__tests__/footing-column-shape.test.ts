import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore } from '../index';
import { placeFrame } from '../../model/building/build-on-grid';
import { combineFootings, placeFootings, supportedNodes } from '../../model/foundation/generate';
import { designGeneralFooting, refusalKey } from '../../engine/foundation/general-footing';
import { footingDesignInput, sizeModelFootings } from '../footing-sizing';
import { sectionForShape } from '../column-stack-store';
import type { StructuralGrid } from '../../model/grid';

const grid: StructuralGrid = {
  axes: [{ id: 'x0', name: '1', axis: 'x', at: 0 }, { id: 'x1', name: '2', axis: 'x', at: 6 }, { id: 'y0', name: 'A', axis: 'y', at: 0 }],
  levels: [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }],
};
const SQUARE = sectionForShape({ kind: 'rect', b: 0.4, h: 0.4 }), ROUND = sectionForShape({ kind: 'circle', D: 0.4 });
const { b: _b, h: _h, ...UNSIZED } = { ...SQUARE, shape: 'generic' };
const MATS = { bottomX: { diameterMm: 16, spacing: 0.15 }, bottomY: { diameterMm: 16, spacing: 0.15 } };

beforeEach(() => { modelStore.clear(); historyStore.clear(); resultsStore.clear(); });

function onColumnsOf(section: object, steel = false) {
  const sec = modelStore.addSection(section as never);
  const material = steel ? modelStore.addMaterial({ name: 'A500', e: 200000, nu: 0.3, rho: 78.5, fy: 315 }) : modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  placeFrame(grid, { x: ['x0', 'x1'], y: ['y0', 'y0'], levels: ['N0', 'N1'], columns: { sectionId: sec, materialId: material }, beamsX: null, beamsY: null }, { fixBase: true });
  const soil = modelStore.addSoilProfile('sand');
  modelStore.updateSoilProfile(soil, { bearing: { kind: 'allowablePressure', allowableBearingKPa: 200 } });
  modelStore.setDefaultSoilProfile(soil);
  const all = supportedNodes().all;
  const res = (fz: number) => ({ displacements: [], elementForces: [], quadStresses: [], reactions: all.map((nodeId) => ({ nodeId, fx: 0, fy: 0, fz, mx: 0, my: 0, mz: 0 })) }) as never;
  resultsStore.setCombinationResults3D(new Map([[1, res(400)], [2, res(200)]]), new Map([[1, res(900)]]), {} as never);
  return all;
}
const footingsOf = () => [...modelStore.model.footings.values()];

describe('designing only the bars of a footing again', () => {
  const withMats = (section: object) => {
    onColumnsOf(section);
    for (const id of placeFootings(supportedNodes().bare, { kind: 'isolated', thickness: 0.5 })) modelStore.updateFooting(id, { B: 2, L: 2, mats: MATS });
    expect(footingsOf()).toHaveLength(2);
  };
  it.each([['a round column', ROUND], ['a column of no width and depth', UNSIZED]])('keeps the bars it has under %s, which no design would give back', (_, section) => {
    withMats(section);
    expect(sizeModelFootings('reinforce').map((r) => r.result)).toEqual(Array(2).fill(expect.objectContaining({ reached: false, reason: 'refused' })));
    expect(footingsOf().map((f) => f.mats)).toEqual([MATS, MATS]);
  });
  it('clears them under a square one, whose design puts them back', () => {
    withMats(SQUARE);
    expect(sizeModelFootings('reinforce').every((r) => r.result.reached)).toBe(true);
    expect(footingsOf().every((f) => f.mats === undefined)).toBe(true);
    expect('refused' in designGeneralFooting(footingDesignInput(footingsOf()[0]!))).toBe(false);
  });
});

describe('the footing editor', () => {
  const designOf = (section: object, steel = false, combined = false) => {
    const nodes = onColumnsOf(section, steel);
    if (combined) combineFootings(nodes, 0.6); else placeFootings(supportedNodes().bare, { kind: 'isolated', thickness: 0.5 });
    const f = footingsOf()[0]!;
    modelStore.updateFooting(f.id, { B: combined ? 8 : 2.2, L: 2.2, ...(combined ? { eccentricityB: 3 } : {}) });
    return designGeneralFooting(footingDesignInput(modelStore.model.footings.get(f.id)!));
  };
  it.each([['round', ROUND], ['unsized', UNSIZED]])('draws no design under a %s column of concrete, its own or one it carries', (_, section) => {
    for (const combined of [false, true]) {
      const d = designOf(section, false, combined);
      expect(d).toEqual({ refused: 'columnShape' });
      modelStore.clear(); resultsStore.clear();
    }
    expect(refusalKey('columnShape')).toBe('footing.run.columnShape');
    expect(refusalKey('noReaction')).toBe('footing.general.noReaction');
  });
  it.each([['a square one', SQUARE, false], ['a steel one', ROUND, true]])('designs under %s', (_, section, steel) => expect(designOf(section, steel)).not.toHaveProperty('refused'));
});
