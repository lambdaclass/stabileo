import { describe, expect, it } from 'vitest';
import { checkBasePlateNbr, weldedWasherShear } from '../base-plate-nbr8800';
import { boltLayoutEnvelope } from '../bolt-geometry';
import { designBoltedJoint, type BoltLayoutChoice } from '../bolted-joint';
import { columnAtMomentJoint, webCompressionBuckling, webCrippling } from '../column-web';
import { blockShear, shearStrength, tensionStrength } from '../connecting-elements';
import { designFilletWeld } from '../fillet-weld';
import { NBR_8800 } from '../provisions';
import { pryingCapacity } from '../prying';
import { checkBoltGroup, checkFilletWeld } from '../../engine/connection-design';

const area = (d: number) => (Math.PI * d * d) / 4;
const layout: BoltLayoutChoice = { diameterMm: 20, grade: 'A325', threads: 'included', count: 4, rows: 2, spacingMm: 60, edgeDistanceMm: 35 };
const check = (d: { checks: Array<{ id: string; capacityKN: number | null; ratio: number | null; clause: string }> }, id: string) => d.checks.find((c) => c.id === id)!;

describe('NBR 8800:2024 6.3, bolts', () => {
  const d = designBoltedJoint(layout, { thicknessMm: 10, fuMPa: 400 }, { shearKN: 200, tensionKN: 240 }, 'nbr8800');

  it('shear is 0,45·Ab·fub/1,35 and tension 0,75·Ab·fub/1,35', () => {
    expect(check(d, 'boltShear').capacityKN).toBeCloseTo((4 * 0.45 * area(20) * 830) / 1.35 / 1000, 6);
    expect(check(d, 'boltTension').capacityKN).toBeCloseTo((4 * 0.75 * area(20) * 830) / 1.35 / 1000, 6);
    expect(check(d, 'boltShear').clause).toBe('6.3.3.2');
  });

  it('tension beside shear lies on the unit circle of 6.3.3.4', () => {
    const v = 200 / check(d, 'boltShear').capacityKN!, t = check(d, 'combined').capacityKN! / check(d, 'boltTension').capacityKN!;
    expect(v * v + t * t).toBeCloseTo(1, 9);
  });

  it('bearing sums the end and the interior bolts at 1,2·lf·t·fu ≤ 2,4·db·t·fu', () => {
    const end = Math.min(1.2 * (35 - 11), 48) * 10 * 400, inner = Math.min(1.2 * (60 - 22), 48) * 10 * 400;
    const shear = 0.45 * area(20) * 830;
    expect(check(d, 'bearing').capacityKN).toBeCloseTo((2 * Math.min(end, shear) + 2 * Math.min(inner, shear)) / 1.35 / 1000, 6);
  });

  it('a common bolt has a value with the threads out of the plane, the same one', () => {
    expect(NBR_8800.boltShear(20, 'A307', 'excluded')).toBe(NBR_8800.boltShear(20, 'A307', 'included'));
    expect(NBR_8800.boltShear(20, 'A325', 'excluded')! / NBR_8800.boltShear(20, 'A325', 'included')!).toBeCloseTo(0.56 / 0.45, 12);
  });

  it('spacing is 2,7·db with one diameter clear, and Tabela 16 rules any edge', () => {
    const e = boltLayoutEnvelope({ code: 'nbr8800', diameterMm: 20, plateThicknessMm: 10, edgeFinish: 'sheared' });
    expect(e.minSpacing.valueMm).toBeCloseTo(54, 9);
    expect(e.minEdgeDistance.valueMm).toBe(26);
    expect(boltLayoutEnvelope({ code: 'nbr8800', diameterMm: 36 }).minEdgeDistance.valueMm).toBe(45);
  });

  it('the calculator agrees with the joint for the same material', () => {
    const r = checkBoltGroup({ diameter: 20, grade: '8.8', count: 4, shearPlanes: 1, threadsInShear: true, plateThickness: 10, plateFu: 400, edgeDistance: 35, Vu: 100, Tu: 100, code: 'nbr8800' });
    expect(r.phiRnShear).toBeCloseTo((check(d, 'boltShear').capacityKN! * 800) / 830, 6);
    expect(r.phiRnTension).toBeCloseTo((check(d, 'boltTension').capacityKN! * 800) / 830, 6);
    expect(r.ratioInteraction).toBeCloseTo(100 / (r.phiRnTension * Math.sqrt(1 - (100 / r.phiRnShear) ** 2)), 9);
  });
});

describe('NBR 8800:2024 6.2, fillets', () => {
  it('is 0,6·Aw·fw/1,35, with the least leg by the thinner part', () => {
    const w = designFilletWeld({ legMm: 6, lengthMm: 200, runs: 2, fexxMPa: 485, thickerPartMm: 25, thinnerPartMm: 12.5, demandKN: 100, code: 'nbr8800' });
    expect(w.checks.find((c) => c.id === 'strength')!.limit).toBeCloseTo((0.6 * 0.707 * 6 * 400 * 485) / 1.35 / 1000, 6);
    expect(w.checks.find((c) => c.id === 'minimumSize')).toMatchObject({ limit: 5, state: 'adequate', clause: '6.2.6.2.1' });
    expect(w.checks.find((c) => c.id === 'maximumSize')!.limit).toBe(11);
  });

  it('a run is at least 40 mm long', () => {
    const w = designFilletWeld({ legMm: 5, lengthMm: 30, fexxMPa: 485, thickerPartMm: 10, thinnerPartMm: 10, demandKN: 1, code: 'nbr8800' });
    expect(w.checks.find((c) => c.id === 'minimumLength')).toMatchObject({ limit: 40, state: 'exceeded' });
  });

  it('the calculator takes the same factor', () => {
    const at = (code?: 'nbr8800') => checkFilletWeld({ legSize: 6, length: 200, Fexx: 485, Vu: 10, plateThickness: 10, code }).phiRn;
    expect(at('nbr8800') / at()).toBeCloseTo(1 / 1.35 / 0.6, 9);
  });
});

describe('NBR 8800:2024 6.5 and 5.7, connected parts', () => {
  const plate = { Fy: 250, Fu: 400, code: 'nbr8800' as const };
  it('yields at γa1 and ruptures at γa2', () => {
    expect(tensionStrength({ Ag: 20, An: 19, ...plate, boltedPlate: true }).phiRn).toBeCloseTo(Math.min((250 * 20) / 11, (400 * 17) / 13.5), 6);
    expect(shearStrength({ Agv: 20, Anv: 12, ...plate })).toEqual({ phiRn: (0.6 * 400 * 12) / 10 / 1.35, governs: '6.5.5-b)' });
    expect(blockShear({ Agv: 20, Anv: 14, Ant: 5, ...plate }).phiRn).toBeCloseTo((Math.min(0.6 * 400 * 14, 0.6 * 250 * 20) + 400 * 5) / 13.5, 6);
  });

  it('web crippling and compression buckling of a 300×8 web', () => {
    const i = { d: 30, tw: 0.8, tf: 1.25, N: 1.2, Fyw: 345 };
    const mm = 0.66 * 64 * (1 + 3 * (12 / 300) * (8 / 12.5) ** 1.5) * Math.sqrt((200000 * 345 * 12.5) / 8);
    expect(webCrippling(i, 'nbr8800')).toBeCloseTo(mm / 1.1 / 1000, 6);
    expect(webCrippling({ ...i, nearEnd: true }, 'nbr8800')).toBeCloseTo(mm / 2 / 1.1 / 1000, 6);
    expect(webCompressionBuckling({ h: 26, tw: 0.8, Fyw: 345 }, 'nbr8800')).toBeCloseTo((24 * 512 * Math.sqrt(200000 * 345)) / 260 / 1.1 / 1000, 6);
  });

  it('checks the web for buckling only with beams on both sides', () => {
    const c = { column: { d: 30, tw: 0.8, tf: 1.25, k: 2.5, Fy: 345, A: 80 }, beam: { d: 40, tf: 1.2 }, momentsKNm: [100], columnShearKN: 0, columnAxialKN: 0, code: 'nbr8800' as const };
    expect(columnAtMomentJoint(c).map((x) => x.key)).toEqual(['5.7.2', '5.7.3', '5.7.4', '5.7.7']);
    expect(columnAtMomentJoint({ ...c, bothSides: true }).map((x) => x.key)).toContain('5.7.6');
  });

  it('prying: the capacity is the tension whose flexible plate of 6.3.5.4 is exactly t', () => {
    const g = { B: 145, t: 14, p: 70, b: 40, a: 35, db: 20, dh: 22, Fu: 400, phi: 1 / 1.1 };
    const F = pryingCapacity(g).perBolt;
    const beta = ((35 + 10) / (40 - 10)) * (145 / F - 1), delta = 1 - 22 / 70;
    const alpha = beta >= 1 ? 1 : Math.min(1, beta / (1 - beta) / delta);
    expect(Math.sqrt((4 * 30 * F * 1000 * 1.1) / (70 * 400 * (1 + delta * alpha)))).toBeCloseTo(14, 6);
  });
});

describe('NBR 8800:2024 6.7, column bases', () => {
  const base = { column: { d: 250, bf: 250, tf: 14 }, plate: { N: 410, B: 280, t: 25, Fy: 250 }, concrete: { fc: 25 }, anchors: { count: 4, diameter: 19, Fu: 400, edge: 40 } };
  const sRd = (0.85 * 25) / 1.4;
  const of = (r: ReturnType<typeof checkBasePlateNbr>, id: string) => r.checks.find((c) => c.id === id)!;

  it('C1: uniform pressure, and friction 0,45·N/1,35', () => {
    const r = checkBasePlateNbr({ ...base, Pu: 600, Vu: 50 });
    expect(r.kase).toBe('C1');
    expect(of(r, 'bearing')).toMatchObject({ capacity: sRd });
    expect(of(r, 'bearing').demand).toBeCloseTo(600000 / (410 * 280), 9);
    expect(of(r, 'plate').demand).toBeCloseTo(((410 - 237.5) / 2) * Math.sqrt((2 * 600000) / (410 * 280) / (250 / 1.1)), 6);
    expect(of(r, 'friction').capacity).toBeCloseTo((0.45 * 600) / 1.35, 9);
  });

  it('C2: the pressure is centred on the resultant', () => {
    const r = checkBasePlateNbr({ ...base, Pu: 600, Mu: 30 });
    expect(r.kase).toBe('C2');
    expect(r.bearingLengthMm).toBeCloseTo(410 - 100, 9);
    expect(r.anchorTensionKN).toBe(0);
  });

  it.each([[300, 120, 'C3'], [-50, 60, 'T3']] as const)('N = %d kN, M = %d kN·m: %s in equilibrium', (P, M, kase) => {
    const r = checkBasePlateNbr({ ...base, Pu: P, Mu: M });
    expect(r.kase).toBe(kase);
    const C = (sRd * r.bearingLengthMm * 280) / 1000, a = 205 - 40;
    expect(C - r.anchorTensionKN).toBeCloseTo(P, 6);
    expect((C * (205 - r.bearingLengthMm / 2) + r.anchorTensionKN * a) / 1000).toBeCloseTo(M, 6);
  });

  it('about both axes, is the case of one axis when the other moment vanishes, and worse as it grows', () => {
    for (const [P, M] of [[600, 30], [300, 120], [-100, 10], [-50, 60]] as const) {
      const one = checkBasePlateNbr({ ...base, Pu: P, Mu: M, Vu: 20 }), two = (Mw: number) => checkBasePlateNbr({ ...base, Pu: P, Mu: M, Mw, Vu: 20 });
      expect(two(1e-6).kase).toBe('two axes');
      for (const id of ['bearing', 'plate', 'anchorTension'] as const) if (of(one, id)) expect(of(two(1e-6), id).demand, `${P} ${id}`).toBeCloseTo(of(one, id).demand, 2);
      const worst = [0.001, 5, 10].map((Mw) => Math.max(...two(Mw).checks.filter((c) => c.id !== 'friction' && c.id !== 'anchorShear').map((c) => c.ratio)));
      expect(worst[1]).toBeGreaterThanOrEqual(worst[0]! - 1e-9);
      expect(worst[2]).toBeGreaterThan(worst[0]!);
    }
  });

  it('T1 and T2: the tension is shared by the anchors, and shear leaves by the welded washers', () => {
    expect(of(checkBasePlateNbr({ ...base, Pu: -100 }), 'anchorTension').demand).toBeCloseTo(25, 9);
    const r = checkBasePlateNbr({ ...base, Pu: -100, Mu: 10, Vu: 20 });
    expect(r.kase).toBe('T2');
    expect(of(r, 'anchorTension').demand).toBeCloseTo((100 + 10000 / 165) / 4, 9);
    expect(of(r, 'anchorShear')).toMatchObject({ key: '6.7.2.5', demand: 5 });
  });

  it('the washer shear falls with the anchor tension and with a deeper plate', () => {
    const v = (tp: number, Ft: number) => weldedWasherShear({ diameter: 25, Fu: 400 }, tp, 250, Ft, sRd);
    expect(v(20, 0)).toBeGreaterThan(v(20, 30000));
    expect(v(20, 0)).toBeGreaterThan(v(40, 0));
  });

  it('a plate too small for the moment fails, never NaN', () => {
    const r = checkBasePlateNbr({ ...base, Pu: 300, Mu: 900 });
    expect(of(r, 'bearing').ratio).toBeGreaterThan(1);
  });
});
