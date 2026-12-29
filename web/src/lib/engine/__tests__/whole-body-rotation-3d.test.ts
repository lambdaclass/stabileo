/** A beam whose start releases My turns as a whole about the vertical axis unless its end is held sideways. */
import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../store';
import { initSolver } from '../wasm-solver';
import type { AnalysisResults3D } from '../types-3d';

const START = { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false };
const END = { tx: false, ty: false, tz: true, rx: false, ry: false, rz: false };
const L = 5, Q = 10;

function solve(endHeldSideways: boolean, vertical: boolean) {
  historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(L, 0, 0), e = modelStore.addElement(a, b);
  modelStore.addSupport(a, 'custom3d', undefined, { dofRestraints: START });
  modelStore.addSupport(b, 'custom3d', undefined, { dofRestraints: { ...END, ty: endHeldSideways } });
  modelStore.toggleRelease(e, 'i', 'my');
  if (vertical) modelStore.addDistributedLoad3D(e, 0, 0, -Q, -Q); else modelStore.addNodalLoad3D(b, Q, 0, 0, 0, 0, 0);
  return modelStore.solve3D(false, false, false);
}

beforeAll(async () => { await initSolver(); });

describe('a structure free to turn as a whole, under loads that do not push the turn', () => {
  it.each([true, false])('is refused (vertical load: %s)', (vertical) => {
    expect(solve(false, vertical)).toMatch(/mechanism/);
  });

  it('solves once its end is held sideways, with q·L/2 at each support', () => {
    const r = solve(true, true);
    expect(typeof r).toBe('object');
    for (const at of (r as AnalysisResults3D).reactions) expect(at.fz).toBeCloseTo((Q * L) / 2, 6);
  });
});
