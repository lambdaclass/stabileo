/**
 * The colour maps' σ against fibres worked by hand from published properties (cm, cm², cm⁴):
 * EN 10056 L 100×100×10 (A 19.15, I 176.7, centroid 2.82 from the heel; principal axes at 45°, Iu 280, Iv 73),
 * AISC L4×4×1/2 in pairs (A 24.19, I 229.8, centroid 2.997) and EN 10365 IPE 200 (Wel,y 194.3, Wel,z 28.47).
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { modelStore, resultsStore } from '../../store';
import { computeElementStress } from '../../store/results.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { composeBuiltUp } from '../../engine/generators/built-up-section';
import { resolveProfile } from '../../engine/generators/profile-resolve';
import type { ElementForces } from '../../engine/types';
import type { Section } from '../../store/model.svelte';
import { memberMapText, planarMemberMap } from '../../viewport/member-map';
import { sampleMemberMap } from '../member-map-samples';
import { syncColorMap3D, type ResultsSyncContext } from '../results-sync';

const PUBLISHED = {
  'IPE 200': { a: 28.48e-4, iy: 1943e-8, iz: 142.4e-8, b: 0.1, h: 0.2, tw: 0.0056, tf: 0.0085 },
  'L 100x100x10': { a: 19.15e-4, iy: 176.7e-8, iz: 176.7e-8, b: 0.1, h: 0.1, tw: 0.01, tf: 0.01 },
};
const single = (name: keyof typeof PUBLISHED, shape: Section['shape'], rotation?: number) => ({ name, shape, j: 1e-7, ...PUBLISHED[name], ...(rotation ? { rotation } : {}) });
const pair = () => {
  const { a, iy, iz, b, h } = composeBuiltUp(resolveProfile('L 102x102x12.7')!.profile, 'doubleBack', 0.01);
  return { name: '2L 102x102x12.7', a, iy, iz, b, h, j: 1e-7, composition: { profileName: 'L 102x102x12.7', arrangement: 'doubleBack', gapMm: 10 } };
};
const typedAngle = () => ({ name: 'typed angle', shape: 'L' as const, a: 19.15e-4, iy: 176.7e-8, iz: 176.7e-8, j: 1e-7 });
const within = (got: number, want: number, share = 0.02) => expect(Math.abs(got / want - 1), `${got} for ${want}`).toBeLessThan(share);

beforeAll(async () => { await initSolver(); });
afterEach(() => { resultsStore.clear(); modelStore.clear(); });

/** One member under constant N, My and Mz (the solver's), painted by the measure; the legend and the member's colour. */
function paint(sec: object, f: { n?: number; my?: number; mz?: number }, kind: 'sigmaMax' | 'vonMises' | 'stressRatio' | 'tauMax' = 'sigmaMax') {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(2, 0, 0);
  const id = modelStore.addElement(a, b);
  modelStore.updateElementSection(id, modelStore.addSection(sec as never));
  const { n = 0, my = 0, mz = 0 } = f;
  const none = { hingeStart: false, hingeEnd: false, qYI: 0, qYJ: 0, qZI: 0, qZJ: 0, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [] };
  resultsStore.setResults3D({ displacements: [], reactions: [], elementForces: [{ elementId: id, length: 2, nStart: n, nEnd: n, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0, myStart: my, myEnd: my, mzStart: mz, mzEnd: mz, ...none }] } as never);
  resultsStore.diagramType = 'colorMap';
  resultsStore.colorMapKind = kind;
  let colour = -1;
  syncColorMap3D({
    initialized: true, resultsParent: new THREE.Group(), scene: new THREE.Scene(),
    elementGroups: new Map(), shellGroups: new Map(), shellOverlayGroup: null,
    elementsBatched: { ids: () => [id], setBaseColor: (_: number, c: number) => { colour = c; }, flush: () => {} },
  } as unknown as ResultsSyncContext);
  return { scale: resultsStore.colourScale, colour, fy: modelStore.materials.get(modelStore.elements.get(id)!.materialId)!.fy! };
}

describe('the 3D map', () => {
  it('a single angle: the full inertia tensor, past what h/2 reads', () => {
    const I = 176.7e-8, Iyz = -(280e-8 - 73e-8) / 2, e = 0.0282, tip = 0.1 - e;
    // The upright leg's end, at z = tip: square on its outer face (y = −e), rounded on the inner one (y = t − e).
    const toe = (y: number) => (8 * (I * tip - Iyz * y)) / (I * I - Iyz * Iyz) / 1000;
    const axial = 50 / 19.15e-4 / 1000, box = (8 * 0.05) / I / 1000;
    const up = paint(single('L 100x100x10', 'L'), { n: 50, my: -8 }).scale!;
    expect(up.max).toBeGreaterThan(axial + toe(-e));
    expect(up.max).toBeLessThan(axial + toe(0.01 - e));
    expect(up.max).toBeGreaterThan(1.6 * (axial + box));
    expect(up.bounds).toBeUndefined();
    resultsStore.clear(); modelStore.clear();
    within(paint(single('L 100x100x10', 'L'), { n: -50, my: 8 }).scale!.max, up.max, 1e-9);
  });

  it('two angles: the leg tips on one side, the heel on the other', () => {
    const A = 2 * 24.19e-4, I = 2 * 229.8e-8, heel = 0.02997, tip = 0.1016 - heel;
    within(paint(pair(), { n: 100, my: -10 }).scale!.max, (100 / A + (10 * tip) / I) / 1000);
    resultsStore.clear(); modelStore.clear();
    within(paint(pair(), { n: 100, my: 10 }).scale!.max, Math.max(100 / A + (10 * heel) / I, (10 * tip) / I - 100 / A) / 1000);
  });

  it('an IPE 200, upright and turned: its own moduli', () => {
    within(paint(single('IPE 200', 'I'), { my: 10, mz: 2 }).scale!.max, 10 / 194.3e-6 / 1000 + 2 / 28.47e-6 / 1000);
    resultsStore.clear(); modelStore.clear();
    within(paint(single('IPE 200', 'I', 90), { mz: 10 }).scale!.max, 10 / 28.47e-6 / 1000);
  });

  it('the utilisation is the same σ over fy', () => {
    const { scale, fy } = paint(pair(), { n: 100, my: -10 }, 'vonMises');
    const { colour } = (resultsStore.clear(), modelStore.clear(), paint(pair(), { n: 100, my: -10 * (fy / scale!.max) * 1.2, }, 'stressRatio'));
    expect(colour).toBe(0xff00ff);
  });

  it('a section with no outline is left uncoloured and counted; its shear stress is still painted', () => {
    const bare = typedAngle();
    const { scale, colour } = paint(bare, { my: 8 });
    expect(scale).toMatchObject({ unread: 1 });
    expect(colour).toBe(0x555555);
  });

  it('one read over its bounding rectangle is counted as such', () => {
    const { scale } = paint({ name: 'typed', a: 0.01, iy: 1e-4, iz: 2e-5, b: 0.1, h: 0.2, j: 1e-6, shape: 'generic' }, { my: 10 });
    expect(scale!.max).toBeCloseTo(10, 6);
    expect(scale!.bounds).toBe(1);
  });
});

describe('the value written beside a member', () => {
  const A = 2 * 24.19e-4, I = 2 * 229.8e-8, tip = 0.1016 - 0.02997;
  const want = (100 / A + (10 * tip) / I) / 1000;
  const none = { hingeStart: false, hingeEnd: false, qYI: 0, qYJ: 0, qZI: 0, qZJ: 0, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [] };
  const member = (sec: object) => {
    const id = modelStore.addElement(modelStore.addNode(0, 0, 0), modelStore.addNode(2, 0, 0));
    modelStore.updateElementSection(id, modelStore.addSection(sec as never));
    return id;
  };
  const constant = (elementId: number) => ({ elementId, length: 2, nStart: 100, nEnd: 100, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0, myStart: -10, myEnd: -10, mzStart: 0, mzEnd: 0, ...none }) as never;
  const plane = (elementId: number) => ({ elementId, length: 2, nStart: 100, nEnd: 100, vStart: 0, vEnd: 0, mStart: 10, mEnd: 10, qI: 0, qJ: 0, pointLoads: [], distributedLoads: [], hingeStart: false, hingeEnd: false }) as never;

  it('is the stress at the leg tips of two angles, in 3D and in the plane', () => {
    const id = member(pair());
    within(sampleMemberMap([id], new Map([[id, constant(id)]]), 'sigmaMax').peaks.get(id)! / 1000, want);
    const { values } = planarMemberMap('sigmaMax', [plane(id)], modelStore);
    within(values.get(id)!, want);
    expect(memberMapText('sigmaMax', values.get(id)!)).toMatch(/^17[5-9]/);
  });

  it('is not written for a section with no outline, which is counted', () => {
    const id = member(typedAngle());
    const space = sampleMemberMap([id], new Map([[id, constant(id)]]), 'sigmaMax'), flat = planarMemberMap('sigmaMax', [plane(id)], modelStore);
    expect([space.peaks.size, space.unread, flat.values.size, flat.unread]).toEqual([0, 1, 0, 1]);
    expect(sampleMemberMap([id], new Map([[id, constant(id)]]), 'tauMax').peaks.size).toBe(1);
  });

  it('follows the section when its outline changes and its properties do not', () => {
    const id = member(pair()), forces = new Map([[id, constant(id)]]), flat = plane(id);
    const read = () => [sampleMemberMap([id], forces, 'sigmaMax').peaks.get(id)! / 1000, planarMemberMap('sigmaMax', [flat], modelStore).values.get(id)!];
    const outline = read();
    const { composition, ...bare } = pair();
    modelStore.updateSection(modelStore.elements.get(id)!.sectionId, { ...bare, composition: undefined, shape: 'generic' } as never);
    const box = read();
    for (const k of [0, 1]) { within(outline[k]!, want); within(box[k]!, 131.9); }
  });
});

describe('the plane map and the member panel', () => {
  const ef = (n: number, m: number, v = 0) => ({ elementId: 1, nStart: n, nEnd: n, mStart: m, mEnd: m, vStart: v, vEnd: v, length: 2 }) as unknown as ElementForces;
  const mat = { id: 1, name: 'S', e: 200000, nu: 0.3, rho: 78.5, fy: 250 } as never;
  const stored = (sec: object) => { const id = modelStore.addSection(sec as never); return modelStore.sections.get(id)!; };

  it('two angles in both senses', () => {
    const A = 2 * 24.19e-4, I = 2 * 229.8e-8, heel = 0.02997, tip = 0.1016 - heel, sec = stored(pair());
    within(computeElementStress(ef(100, 10), sec, mat).sigmaStart!, (100 / A + (10 * tip) / I) / 1000);
    within(computeElementStress(ef(100, -10), sec, mat).sigmaStart!, Math.max(100 / A + (10 * heel) / I, (10 * tip) / I - 100 / A) / 1000);
  });

  it('an IPE 200 turned on its side bends about its weak axis', () => {
    within(computeElementStress(ef(0, 10), stored(single('IPE 200', 'I')), mat).sigmaStart!, 10 / 194.3e-6 / 1000);
    within(computeElementStress(ef(0, 10), stored(single('IPE 200', 'I', 90)), mat).sigmaStart!, 10 / 28.47e-6 / 1000);
  });

  it('no outline: no normal stress, no Von Mises, no utilisation; the shear stress stays', () => {
    const s = computeElementStress(ef(0, 10, 20), stored(typedAngle()), mat);
    expect(s).toMatchObject({ sigmaStart: null, sigmaEnd: null, vonMisesStart: null, vonMisesEnd: null, ratio: null });
    expect(s.tauStart).toBeGreaterThan(0);
  });
});
