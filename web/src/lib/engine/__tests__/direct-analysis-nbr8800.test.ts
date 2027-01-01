/** NBR 8800:2024, 4.10: the class of the structure, its stiffness and its notional loads, on a cantilever with an exact P-Δ solution. */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import '../../store/index';
import { initSolver } from '../wasm-solver';
import { runDirectAnalysis, swayClassOf } from '../direct-analysis';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); });

const L = 4;
const stiffness = () => {
  const s = [...modelStore.sections.values()][0]!;
  return [...modelStore.materials.values()][0]!.e * 1000 * Math.min(s.iy ?? s.iz, s.iz);
};
const amplifier = (P: number, factor: number) => { const u = L * Math.sqrt(P / (stiffness() * factor)); return (3 * (Math.tan(u) - u)) / u ** 3; };
const moment = (P: number, H: number, factor: number) => { const k = Math.sqrt(P / (stiffness() * factor)); return (H * Math.tan(k * L)) / k; };

async function column(P: number, H = 0) {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, L);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.addSupport(a, 'fixed3d');
  modelStore.addNodalLoad3D(b, H, H, -P, 0, 0, 0);
  const combo = modelStore.addCombination('D', [{ caseId: 1, factor: 1 }]);
  const m = modelStore.model;
  const r = await runDirectAnalysis(m as never, m.loadCases, m.combinations.filter((c) => c.id === combo), { includeSelfWeight: false, settings: { notional: 0.002, tauB: 'iterate', method: 'nbr8800' } });
  if (typeof r === 'string') throw new Error(r);
  const f = r.perCombo.get(combo)?.elementForces.find((x) => x.elementId === e);
  return { r, info: r.info.get(combo)!, base: f ? Math.max(Math.abs(f.myStart), Math.abs(f.mzStart)) : null };
}

describe('NBR 8800 stability', () => {
  it('the classes meet at 1.10 and 1.40', () => {
    expect([1, 1.1, 1.101, 1.4, 1.401, Infinity].map(swayClassOf)).toEqual(['small', 'small', 'medium', 'medium', 'large', 'large']);
  });

  it.each([['small', 8, 1], ['medium', 30, 0.8], ['large', 55, 0.8]] as const)('%s, %s kN: gravity with 0.3 %% of it to the side, on %s of the stiffness', async (cls, P, factor) => {
    const { r, info, base } = await column(P);
    expect(r.sway!.class).toBe(cls);
    expect(Math.abs(r.sway!.ratio / amplifier(P, 1) - 1)).toBeLessThan(0.02);
    expect(['+X', '-X', '+Y', '-Y']).toContain(info.notional);
    expect(info.tauB.size).toBe(0);
    expect(Math.abs(base! / moment(P, 0.003 * P, factor) - 1)).toBeLessThan(0.02);
  });

  it('with a horizontal load the notional ones join only in the large class', async () => {
    const medium = await column(30, 1);
    expect([medium.r.sway!.class, medium.info.notional]).toEqual(['medium', 'none']);
    modelStore.clear();
    const large = await column(55, 1);
    expect([large.r.sway!.class, large.info.notional]).toEqual(['large', 'lateral']);
  });

  it('with no equilibrium the class is large and no forces are given', async () => {
    const { r, info, base } = await column(400);
    expect(r.sway!.class).toBe('large');
    expect(info.stable).toBe(false);
    expect(base).toBeNull();
  });
});
