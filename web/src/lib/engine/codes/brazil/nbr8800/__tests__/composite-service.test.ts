import { describe, expect, it } from 'vitest';
import { concreteModulus } from '../../../../../data/non-metal-grades';
import { nbrCompositeRows, type NbrCompositeDemand } from '../composite';
import { beamStrength, type BeamSpec } from '../composite-beam';
import { deflectionShares, elasticBeam, homogenised, slabStress, undersideStress, type StageMoment } from '../composite-service';

const plates = 2 * 0.15 * 0.0107 + 0.0071 * 0.2786, iy = (0.15 * 0.3 ** 3 - (0.15 - 0.0071) * 0.2786 ** 3) / 12;
const ipe = { kind: 'I' as const, b: 0.15, h: 0.3, tw: 0.0071, tf: 0.0107, a: plates, iy, iz: 6.0e-6, fy: 250, fu: 400, rolled: true };
const slab: BeamSpec = { kind: 'beam', fc: 25, bEff: 1.5, tc: 0.12 };
const alphaE = 2e5 / concreteModulus('BR', 25);
const at = (d: Partial<NbrCompositeDemand>): NbrCompositeDemand => ({ n: 0, vStrong: 0, vWeak: 0, mStrong: 0, mWeak: 0, comboName: 'U', x: 0, ...d });
const pick = (rows: ReturnType<typeof nbrCompositeRows>, key: string) => rows.find((r) => r.titleKey === `check.composite.${key}`);
const stage = (before: number, after: number): StageMoment[] => [{ comboName: 'S', x: 4, before, after }];

/** The homogenised inertia by slicing: tension in the concrete ignored, equilibrium of first moments. */
function sliced(n: number, width: number, tc: number, gap: number): number {
  const N = 40000, H = 0.3 + gap + tc, d = H / N, w = (y: number) => (y < 0.3 ? (y < 0.0107 || y > 0.2893 ? 0.15 : 0.0071) : y > 0.3 + gap ? -width / n : 0);
  let lo = 0, hi = H;
  const moment = (na: number, p: number) => { let s = 0; for (let k = 0; k < N; k++) { const y = (k + 0.5) * d, b = w(y); if (b >= 0) s += b * (y - na) ** p * d; else if (y > na) s -= b * (y - na) ** p * d; } return s; };
  for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (moment(mid, 1) > 0) lo = mid; else hi = mid; }
  return moment(lo, 2);
}

describe('NBR 8800:2024 L.1.2, the homogenised section', () => {
  it.each([[1, 1.5, 0.12, 0], [3, 1.5, 0.12, 0], [1, 3, 0.2, 0], [3, 2, 0.08, 0.075]])('αE × %s, a slab of %s × %s m over %s m of deck, against slices', (times, bEff, tc, hF) => {
    const spec: BeamSpec = { ...slab, bEff, tc, ...(hF ? { deck: { hF, ribs: 'perpendicular' as const, perRib: 1 } } : {}) };
    const h = homogenised(ipe, spec, times);
    expect(h.n).toBeCloseTo(times * alphaE, 9);
    expect(h.I / sliced(h.n, bEff, tc, hF)).toBeCloseTo(1, 3);
    expect(h.bottom + h.top).toBeCloseTo(0.3 + hF + tc, 9);
  });

  it('a wide thick slab keeps the axis inside it, with its tension ignored', () => {
    expect(homogenised(ipe, { ...slab, bEff: 3, tc: 0.2 }).cracked).toBe(true);
    expect(homogenised(ipe, slab, 3).cracked).toBe(false);
  });

  it('partial interaction takes the root of ΣQRd/Fhd', () => {
    const spec = { ...slab, studs: { count: 8, d: 0.019, fu: 415 } }, b = beamStrength(ipe, spec), tr = homogenised(ipe, spec), e = elasticBeam(ipe, spec, b), Wa = 2 * iy / 0.3;
    expect(b.eta).toBeLessThan(1);
    expect(e.I).toBeCloseTo(iy + Math.sqrt(b.sumQ / b.Fhd) * (tr.I - iy), 12);
    expect(e.W).toBeCloseTo(Wa + Math.sqrt(b.sumQ / b.Fhd) * (tr.I / tr.bottom - Wa), 12);
  });

  it('creep leaves more of the deflection of the steel, and the composite section always takes some away', () => {
    const s = deflectionShares(ipe, slab, beamStrength(ipe, slab));
    expect(s.short).toBeLessThan(s.long);
    expect(s.long).toBeLessThan(1);
    expect(s.short).toBeCloseTo(iy / homogenised(ipe, slab).I, 9);
  });

  it('the stresses in equilibrium with the moment', () => {
    const b = beamStrength(ipe, slab), short = elasticBeam(ipe, slab, b), m = stage(0, 100)[0]!, tr = homogenised(ipe, slab);
    const y = tr.bottom, sigma = (z: number) => 100 * (z - y) / tr.I / 1e3;
    expect(undersideStress(ipe, short, m)).toBeCloseTo(-sigma(0), 6);
    expect(slabStress(short, m)).toBeCloseTo(sigma(0.42) / alphaE, 6);
  });
});

describe('NBR 8800:2024 L.2.3.2, unshored', () => {
  const unshored: BeamSpec = { ...slab, construction: 'unshored' };
  const run = (spec: BeamSpec, moments?: { ultimate: StageMoment[]; service: StageMoment[] }, Lb = 1) => nbrCompositeRows(ipe, spec, { L: 8, Lb, ...(moments ? { stage: moments } : {}) }, [at({ mStrong: 150 })]);

  it('adds the stress of the steel alone to that of the composite section', () => {
    const row = pick(run(unshored, { ultimate: stage(60, 90), service: stage(40, 60) }), 'serviceStress')!, W = homogenised(ipe, slab, 3);
    expect(row).toMatchObject({ clause: 'L.2.3.2-b', capacity: 250 });
    expect(row.demand).toBeCloseTo((40 / (2 * iy / 0.3) + 60 * W.bottom / W.I) / 1e3, 2);
  });

  it('leaves the first stage to the steel, held by a deck across it', () => {
    const moments = { ultimate: stage(60, 90), service: stage(40, 60) }, deck = { hF: 0.05, ribs: 'perpendicular' as const, perRib: 1 };
    const open = pick(run(unshored, moments, 8), 'stageSteel')!, held = pick(run({ ...unshored, deck }, moments, 8), 'stageSteel')!;
    expect(open.demand).toBe(60);
    expect(open.capacity).toBeLessThan(held.capacity!);
    const Z = 0.15 * 0.0107 * 0.2893 + 0.0071 * 0.2786 ** 2 / 4;
    expect(held.capacity).toBeCloseTo(Z * 250e3 / 1.1, 2);
  });

  it('says what it does not know: the construction, the cases, a first stage with no load', () => {
    expect(pick(run(slab), 'construction')!.status).toBe('notVerified');
    expect(pick(run(unshored), 'stageSteel')!.status).toBe('notVerified');
    expect(pick(run(unshored), 'serviceStress')!.status).toBe('notVerified');
    expect(pick(run(unshored, { ultimate: stage(0, 150), service: stage(0, 100) }), 'stageSteel')!.status).toBe('notVerified');
    const shored = run({ ...slab, construction: 'shored' }, { ultimate: stage(0, 150), service: stage(0, 100) });
    expect(pick(shored, 'construction')).toBeUndefined();
    expect(pick(shored, 'stageSteel')).toBeUndefined();
    expect(pick(shored, 'serviceStress')!.clause).toBe('L.1.2.3');
  });

  it('a web between the two limits takes the elastic stresses, and past the second none', () => {
    const plate = (tw: number) => ({ ...ipe, h: 0.8, b: 0.25, tf: 0.0125, tw, a: 2 * 0.25 * 0.0125 + 0.775 * tw, iy: (0.25 * 0.8 ** 3 - (0.25 - tw) * 0.775 ** 3) / 12, rolled: false });
    const go = (tw: number, spec: BeamSpec) => nbrCompositeRows(plate(tw), spec, { L: 12, Lb: 1, stage: { ultimate: stage(200, 400), service: stage(140, 280) } }, [at({ mStrong: 600 })]);
    expect(pick(go(0.008, unshored), 'beamPositive')!.unit).toBe('kN·m');
    const slender = go(0.006, unshored), s = plate(0.006), W = homogenised(s, slab, 3);
    expect(pick(slender, 'beamPositive')).toMatchObject({ clause: 'L.2.3.2-c', unit: 'MPa', capacity: 227.273 });
    expect(pick(slender, 'beamPositive')!.demand).toBeCloseTo((200 / (2 * s.iy / 0.8) + 400 * W.bottom / W.I) / 1e3, 2);
    expect(pick(slender, 'slabStress')!.demand).toBeGreaterThan(0);
    expect(go(0.0045, unshored)).toMatchObject([{ status: 'unsupported' }]);
  });
});
