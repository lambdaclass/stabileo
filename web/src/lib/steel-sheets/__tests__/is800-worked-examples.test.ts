/** Worked examples of the flexural members course of Gaya College of Engineering (Dr. G. C. Behera), to IS 800:2007, Fe 410 steel. */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { buildSheet } from '../sheet';

interface Joist { h: number; b: number; tw: number; tf: number; r: number; iz: number; iy: number }
const mm4 = 1e-12;
const ISLB300: Joist = { h: 0.3, b: 0.15, tw: 0.0067, tf: 0.0094, r: 0.015, iz: 7333e4 * mm4, iy: 376e4 * mm4 };
const ISLB325: Joist = { h: 0.325, b: 0.165, tw: 0.007, tf: 0.0098, r: 0.016, iz: 9870e4 * mm4, iy: 510.8e4 * mm4 };
const ISLB550: Joist = { h: 0.55, b: 0.19, tw: 0.0099, tf: 0.015, r: 0.018, iz: 53161.6e4 * mm4, iy: 1335.1e4 * mm4 };

/** A joist on simple supports under equal end moments, kN·m, and a uniform load, kN/m. */
function rowsOf(j: Joist, L: number, M: number, w: number) {
  modelStore.clear(); historyStore.clear(); resultsStore.clear();
  const mat = modelStore.addMaterial({ name: 'E250', e: 200000, nu: 0.3, rho: 0, fy: 250, fu: 410 } as never);
  const hw = j.h - 2 * j.tf, a = 2 * j.b * j.tf + hw * j.tw + (4 - Math.PI) * j.r ** 2, J = (2 * j.b * j.tf ** 3 + (j.h - j.tf) * j.tw ** 3) / 3;
  const sec = modelStore.addSection({ name: 'ISLB', profileFamily: 'ISLB', shape: 'I', fabrication: 'rolled', a, iy: j.iz, iz: j.iy, j: J, h: j.h, b: j.b, tw: j.tw, tf: j.tf, r: j.r } as never);
  const p = modelStore.addNode(0, 0, 3), q = modelStore.addNode(L, 0, 3), e = modelStore.addElement(p, q, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.addSupport(p, 'pinned3d' as never); modelStore.addSupport(q, 'pinned3d' as never);
  modelStore.updateSupport([...modelStore.supports.values()][0]!.id, { type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } } as never);
  if (M) { modelStore.addNodalLoad3D(p, 0, 0, 0, 0, M, 0); modelStore.addNodalLoad3D(q, 0, 0, 0, 0, -M, 0); }
  if (w) modelStore.addDistributedLoad3D(e, 0, 0, -w, -w, undefined, undefined, 1);
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
  return buildSheet('is800-2007').pieces.flatMap((x) => x.members).find((x) => x.elementId === e)!.rows;
}

type Rows = ReturnType<typeof rowsOf>;
const of = (rows: Rows, key: string) => rows.find((r) => r.titleKey === `steelSheet.check.${key}`)!;

/** Md of 8.2.2, kN·m, with the load `zg` metres over the shear centre. */
function unbraced(j: Joist, Zp: number, L: number, zg: number): number {
  const E = 2e8, G = E / 2.6, N = Math.PI ** 2 * E * j.iy / L ** 2, J = (2 * j.b * j.tf ** 3 + (j.h - 2 * j.tf) * j.tw ** 3) / 3, Iw = j.iy * (j.h - j.tf) ** 2 / 4;
  const Mcr = N * (Math.sqrt(Iw / j.iy + G * J / N + zg ** 2) - zg), l = Math.sqrt(Zp * 250e3 / Mcr), f = 0.5 * (1 + 0.21 * (l - 0.2) + l * l);
  return Zp * 250e3 / 1.1 / (f + Math.sqrt(f * f - l * l));
}

describe('IS 800:2007 against published examples', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { modelStore.clear(); uiStore.analysisMode = '3d'; });

  it('ISLB 325, 5 m: the shear strength is 299 kN', () => {
    expect(of(rowsOf(ISLB325, 5, 0, 18), 'shear').capacity! / 299).toBeCloseTo(1, 2);
  });

  it.each([['ISLB 300', ISLB300, 554.32e-6, 4, 61.15], ['ISLB 325', ISLB325, 687.76e-6, 5, 58.57]] as const)('%s unbraced: 8.2.2 gives the published strength or a little more, and the sheet stays under it with the load on the top flange', (_name, j, Zp, L, published) => {
    const centred = unbraced(j, Zp, L, 0);
    expect(centred / published).toBeGreaterThan(0.99);
    expect(centred / published).toBeLessThan(1.16);
    const sheet = of(rowsOf(j, L, 0, 18), 'flexureStrong').capacity!;
    expect(sheet).toBeLessThan(published);
    expect(sheet / unbraced(j, Zp, L, j.h / 2)).toBeCloseTo(1, 1);
  });

  it('ISLB 550 on a short span reaches Zp·fy/γm0 = 506.4 kN·m at most', () => {
    const M = of(rowsOf(ISLB550, 0.5, 0, 45), 'flexureStrong').capacity!;
    expect(M).toBeLessThanOrEqual(506.4 * 1.02);
    expect(M).toBeGreaterThan(506.4 * 0.95);
  });
});
