/**
 * A base plate by hand: HEB 240 (d 240, bf 240, tf 17), plate 400 × 400 × 25 F-24, H-25 with
 * A2/A1 = 4 (√ = 2), four Ø20 anchors F-24 (Fu 370) at 50 mm from the edges.
 *
 *   Compression only, Pu = 1500 kN: fp = 1,5e6/160000 = 9,375 MPa against
 *   fpmax = 0,6·0,85·25·2 = 25,5 MPa. m = (400 − 228)/2 = 86, n = (400 − 192)/2 = 104,
 *   λn' = √(240·240)/4 = 60 → l = 104; t = 104·√(2·1,5e6/(0,9·240·160000)) = 30,6 mm > 25.
 *   With 150 kN·m on 300 kN: e = 500 mm > ecrit = 200 − 300/(2·10,2) = 185,3; f = 150,
 *   Y = 350 − √(350² − 2·300·650/10,2) = 350 − 290,28 = 59,72 mm, T = 10,2·59,72 − 300 = 309,1 kN
 *   on two anchors.
 */
import { describe, it, expect } from 'vitest';
import { checkBasePlate } from '../base-plate';
import { pryingCapacity } from '../prying';

const base = { column: { d: 240, bf: 240, tf: 17 }, plate: { N: 400, B: 400, t: 25, Fy: 240 }, concrete: { fc: 25, A2: 4 * 400 * 400 }, anchors: { count: 4, diameter: 20, Fu: 370, edge: 50 } };

describe('a base plate', () => {
  it('bears on concrete and bends as a cantilever under compression', () => {
    const r = checkBasePlate({ ...base, Pu: 1500 });
    const j8 = r.checks.find((c) => c.key === 'J.8')!, pl = r.checks.find((c) => c.key === 'placa')!;
    expect(j8.demand).toBeCloseTo(9.375, 6);
    expect(j8.capacity).toBeCloseTo(25.5, 6);
    expect(pl.demand).toBeCloseTo(30.6, 1);
    expect(pl.ratio).toBeGreaterThan(1);
  });
  it('takes √(A2/A1) = 1 when no larger support is described (J.8)', () => {
    const r = checkBasePlate({ ...base, concrete: { fc: 25 }, Pu: 1500 });
    expect(r.checks.find((c) => c.key === 'J.8')!.capacity).toBeCloseTo(0.6 * 0.85 * 25, 9);
  });
  it('puts the anchors in tension under a large moment', () => {
    const r = checkBasePlate({ ...base, Pu: 300, Mu: 150 });
    expect(r.bearingLengthMm).toBeCloseTo(59.72, 1);
    expect(r.anchorTensionKN).toBeCloseTo(309.1, 0);
    const a = r.checks.find((c) => c.key === 'J.9 tracción')!;
    // 0,75·0,75·370·314,16 = 65,4 kN per anchor against 154,6.
    expect(a.capacity).toBeCloseTo(65.38, 1);
    expect(a.demand).toBeCloseTo(154.6, 0);
  });
  it('lifted, hangs from both lines of anchors while neither side bears', () => {
    // 120 kN up and 9 kN·m, below 120·0,15 = 18: 60 + 9/0,30 = 90 kN on one line and 30 on the other. The plate bends
    // over x = 150 − 120 + 8,5 = 38,5 mm, with the anchors 30 mm beyond the tips of the flanges: √(38,5² + 30²) = 48,8,
    // 2,11·√(90000·48,8/(400·240)) = 14,27 mm. The cone of the four: (300 + 900)²/(9·300²) = 1,778, and their pull is
    // (90 − 30)·150/120 = 75 mm off: 1/(1 + 150/900) = 0,857; 0,7·1,778·0,857·10·√25·300^1,5/1000 = 277,1 kN against the 120.
    const r = checkBasePlate({ ...base, Pu: -120, Mu: 9 }), of = (key: string) => r.checks.find((c) => c.key === key);
    expect([r.anchorTensionKN, r.bearingLengthMm]).toEqual([expect.closeTo(90, 9), 0]);
    expect(of('J.8')).toBeUndefined();
    expect(of('J.9 tracción')!.demand).toBeCloseTo(45, 9);
    expect(of('placa')!.demand).toBeCloseTo(14.27, 2);
    expect(of('201 §17.6.2')).toMatchObject({ demand: expect.closeTo(120, 9), capacity: expect.closeTo(277.1, 1) });
    expect(of('201 §17.6.3')).toMatchObject({ demand: expect.closeTo(45, 9), capacity: expect.closeTo(65.14, 2) });
    expect(of('201 §17.6.4')).toBeUndefined();
  });
  it('lifted and turned, bears on one edge in equilibrium', () => {
    const r = checkBasePlate({ ...base, Pu: -120, Mu: 150 }), C = 25.5 * 400 * r.bearingLengthMm / 1000;
    expect(r.bearingLengthMm).toBeCloseTo(39.17, 1);
    expect(r.anchorTensionKN - C).toBeCloseTo(120, 6);
    expect(r.anchorTensionKN * 150 + C * (200 - r.bearingLengthMm / 2)).toBeCloseTo(150000, 3);
  });
  it('takes tension and shear at once in the anchors and in the concrete', () => {
    // 120 kN up and 80 kN across: 30 and 20 kN per anchor. Steel (J.3.7): 65,38·(1,3 − 20/34,87) = 47,5 kN left.
    // Pryout (17.7.3): 2·323,3 = 646,6 kN. Together (17.8.3), the nut and the steel in shear of CIRSOC 201,
    // the least of each: 30/65,14 + 20/27,97 = 1,176 ≤ 1,2.
    const at = (Pu: number, Vu: number) => { const r = checkBasePlate({ ...base, Pu, Vu }); return (key: string) => r.checks.find((c) => c.key === key); };
    const of = at(-120, 80);
    expect(of('J.9 tracción')).toMatchObject({ demand: expect.closeTo(30, 9), capacity: expect.closeTo(47.5, 1) });
    expect(of('201 §17.7.3')).toMatchObject({ demand: 80, capacity: expect.closeTo(646.6, 0) });
    expect(of('201 §17.8.3')).toMatchObject({ demand: expect.closeTo(1.176, 3), capacity: 1.2 });
    expect(at(-120, 90)('201 §17.8.3')!.ratio).toBeGreaterThan(1);
    // 17.8.2: with a fifth or less of either there is nothing to add.
    expect(at(-40, 100)('201 §17.8.3')).toBeUndefined();
    expect(at(-120, 20)('201 §17.8.3')).toBeUndefined();
  });
  it('counts no concrete between lines of anchors more than 3·hef apart', () => {
    // hef 100: each line reaches 150 mm, and the two at 400 mm do not meet.
    const wide = { ...base, plate: { ...base.plate, N: 500 }, anchors: { ...base.anchors, hef: 100, spacing: 800 } };
    const r = checkBasePlate({ ...wide, Pu: -120 }), one = (0.7 * 10 * Math.sqrt(base.concrete.fc) * 100 ** 1.5) / 1000;
    expect(r.checks.find((c) => c.key === '201 §17.6.2')!.capacity).toBeCloseTo(one * base.anchors.count, 6);
    const near = checkBasePlate({ ...wide, anchors: { ...wide.anchors, spacing: 300 }, Pu: -120 }), far = checkBasePlate({ ...wide, anchors: { ...wide.anchors, count: 6, spacing: 400 }, Pu: -120 });
    expect(near.checks.find((c) => c.key === '201 §17.6.2')!.capacity).toBeCloseTo(4 * one, 6);
    // Three at 200 mm in the line: (400 + 300)·(300 + 300)/90000 = 4,667 of one.
    expect(far.checks.find((c) => c.key === '201 §17.6.2')!.capacity).toBeCloseTo((4.6667 * one), 1);
  });
  it('goes from compression to uplift without a jump', () => {
    for (const Mu of [0, 40]) {
      const [down, up] = [1e-6, -1e-6].map((Pu) => checkBasePlate({ ...base, Pu, Mu }));
      expect(up!.anchorTensionKN).toBeCloseTo(down!.anchorTensionKN, 4);
    }
  });
});

describe('prying on a T-stub', () => {
  it('needs no reduction when the plate is thicker than tc', () => {
    // B = 120 kN, p = 80, b = 40, a = 40, Ø20 (hole 22), Fu 370: b' = 30, tc = √(4·120000·30/(0,9·80·370)) = 23,2 mm.
    const r = pryingCapacity({ B: 120, t: 25, p: 80, b: 40, a: 40, db: 20, dh: 22, Fu: 370 });
    expect(r.tc).toBeCloseTo(23.2, 1);
    expect(r.perBolt).toBe(120);
    expect(pryingCapacity({ B: 120, t: 16, p: 80, b: 40, a: 40, db: 20, dh: 22, Fu: 370 }).perBolt).toBeLessThan(120);
  });
});
