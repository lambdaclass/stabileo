/**
 * The deflection of a member with rigid offsets is its own, between the ends the offsets give it:
 * against closed forms, and against the same member drawn between nodes of its own that explicit
 * eccentric connections join to the joints.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { initSolver } from '../../engine/wasm-solver';
import { elementStationDeflections, serviceDeflections, serviceSets } from '../service-deflection';

const I = 2e-4, EI = 200e6 * I, Q = 12;
const FIXED = { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true };
const PINNED = { ...FIXED, ry: false };
const ROLLER = { ...PINNED, tx: false };
type Vec = [number, number, number];
type Load = 'distributed' | 'point' | 'moment' | 'self-weight';
interface Case { L: number; ends: [object, object | null]; i?: Vec; j?: Vec; load?: Load; at?: number }

beforeAll(async () => { await initSolver(); });
let selfWeight = true;
beforeEach(() => { selfWeight = uiStore.includeSelfWeight; });
afterEach(() => { uiStore.includeSelfWeight = selfWeight; uiStore.analysisMode = '3d'; });

function deflection(c: Case, drawnBetweenItsEnds = false) {
  historyStore.clear(); resultsStore.clear(); modelStore.clear(); uiStore.analysisMode = 'pro';
  uiStore.includeSelfWeight = c.load === 'self-weight';
  modelStore.setAnalysis({ shearDeformation: 'none' });
  const material = modelStore.addMaterial({ name: 'S', e: 200_000, nu: 0.3, rho: c.load === 'self-weight' ? 78.5 : 0, fy: 250 });
  const section = modelStore.addSection({ name: 'S', a: 0.01, iy: I, iz: 1e-4, j: 1e-4 } as never);
  const joints = [modelStore.addNode(0, 0, 0), modelStore.addNode(c.L, 0, 0)];
  joints.forEach((n, k) => { if (c.ends[k]) modelStore.addSupport(n, 'custom3d', undefined, { dofRestraints: c.ends[k] } as never); });
  const own = drawnBetweenItsEnds ? joints.map((n, k) => {
    const v = [c.i, c.j][k];
    if (!v) return n;
    const end = modelStore.addNode((k ? c.L : 0) + v[0], v[1], v[2]);
    modelStore.addConstraint({ type: 'eccentricConnection', masterNode: n, slaveNode: end, offsetX: v[0], offsetY: v[1], offsetZ: v[2], releases: [false, false, false, false, false, false] } as never);
    return end;
  }) : joints;
  const id = modelStore.addElement(own[0]!, own[1]!, 'frame');
  modelStore.updateElementMaterial(id, material);
  modelStore.updateElementSection(id, section);
  const xyz = (v?: Vec) => (v ? { x: v[0], y: v[1], z: v[2] } : undefined);
  if (!drawnBetweenItsEnds) modelStore.setElementOffset(id, { frame: 'global', i: xyz(c.i), j: xyz(c.j) });
  if (!c.load || c.load === 'distributed') modelStore.addDistributedLoad3D(id, 0, 0, -Q, -Q, undefined, undefined, 1);
  if (c.load === 'point') modelStore.addPointLoadOnElement3D(id, c.at ?? 2.5, 0, -60, 1);
  if (c.load === 'moment') modelStore.addNodalLoad3D(joints[0]!, 0, 0, 0, 0, 50, 0, 1);
  const r = modelStore.solveCombinations3D(c.load === 'self-weight', false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
  const one = [...r.perCase.values()][0]!;
  const stations = elementStationDeflections(id, new Map(one.displacements.map((d) => [d.nodeId, d])), one.elementForces.find((f) => f.elementId === id)!, [0, 0.5, 1]);
  return { max: serviceDeflections([id], serviceSets().sets).get(id)!.max, length: stations.at(-1)!.x, middle: stations[1]!.total };
}

describe('the deflection of a member with rigid offsets', () => {
  it.each([0.3, 0.6])('fixed at both ends, %d m in at each: q·Lc⁴/384EI', (a) => {
    const d = deflection({ L: 6, ends: [FIXED, FIXED], i: [a, 0, 0], j: [-a, 0, 0] }), Lc = 6 - 2 * a;
    expect(d.max / ((Q * Lc ** 4) / (384 * EI))).toBeCloseTo(1, 6);
    expect(d.length).toBeCloseTo(Lc, 9);
  });

  it.each([[6, 0.3], [6, 0.6], [5, -0.5]])('simply supported, %d m with %d m in at each: the arms bend its ends', (L, a) => {
    const d = deflection({ L, ends: [PINNED, ROLLER], i: [a, 0, 0], j: [-a, 0, 0] }), Lc = L - 2 * a;
    const own = (5 * Q * Lc ** 4) / (384 * EI) + ((Q * Lc) / 2) * a * Lc ** 2 / (8 * EI);
    expect(d.max / own).toBeCloseTo(1, 6);
    expect(d.middle / own).toBeCloseTo(1, 6);
  });

  it.each([0.5, 1])('fixed at both ends, %d m out at each, 60 kN at the middle: P·Lc³/192EI', (a) => {
    const Lc = 5 + 2 * a, d = deflection({ L: 5, ends: [FIXED, FIXED], i: [-a, 0, 0], j: [a, 0, 0], load: 'point', at: Lc / 2 });
    expect(d.max / ((60 * Lc ** 3) / (192 * EI))).toBeCloseTo(1, 6);
    expect(d.length).toBeCloseTo(Lc, 9);
  });

  it.each<[string, Case]>([
    ['point load, arms out, fixed', { L: 5, ends: [FIXED, FIXED], i: [-0.5, 0, 0], j: [0.5, 0, 0], load: 'point' }],
    ['point load, arms out, simply supported', { L: 5, ends: [PINNED, ROLLER], i: [-0.5, 0, 0], j: [0.5, 0, 0], load: 'point' }],
    ['point load, arms in, fixed', { L: 6, ends: [FIXED, FIXED], i: [0.6, 0, 0], j: [-0.6, 0, 0], load: 'point' }],
    ['a moment at a node, arms out', { L: 5, ends: [PINNED, ROLLER], i: [-0.5, 0, 0], j: [0.5, 0, 0], load: 'moment' }],
    ['self-weight, arms out', { L: 5, ends: [PINNED, ROLLER], i: [-0.5, 0, 0], j: [0.5, 0, 0], load: 'self-weight' }],
    ['one arm, down and in', { L: 6, ends: [FIXED, FIXED], i: [0.4, 0, -0.3] }],
  ])('is the one of the member drawn between its own ends: %s', (_what, c) => {
    const a = deflection(c), b = deflection(c, true);
    expect(a.max / b.max).toBeCloseTo(1, 6);
    expect(a.length).toBeCloseTo(b.length, 9);
  });

  it.each<[string, Case]>([
    ['a cantilever', { L: 3, ends: [FIXED, null], i: [0.3, 0, 0] }],
    ['a beam hung below its nodes', { L: 6, ends: [PINNED, ROLLER], i: [0, 0, -0.3], j: [0, 0, -0.3] }],
  ])('and %s, right before, stays so', (_what, c) => {
    expect(deflection(c).max / deflection(c, true).max).toBeCloseTo(1, 6);
  });
});
