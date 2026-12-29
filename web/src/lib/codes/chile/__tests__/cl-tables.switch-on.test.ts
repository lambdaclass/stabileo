import { describe, expect, it } from 'vitest';
import type { CombinationInputs } from '../../cirsoc101/combinations';
import { EngineMessageError } from '../../message';
import { clOccupancies, clCrowded, clPartition, clRoofLive, clStorage, findClOccupancy, reduceCl } from '../nch1537-loads';
import { clService, clStrength } from '../nch3171-combinations';
import { EXPOSURE, basicSpeed, continentZone, groundElevationKe, kz, velocityPressure } from '../nch432-wind';
import { ALTITUDES, LATITUDES, PG, groundSnow } from '../nch431-ground';
import { driftHeight, gableThreshold, isLowSlope, roofSnow } from '../nch431-roof';
import { SITE, SYSTEMS, amplification, designSpectrum, findSystem, maxCoefficient, minCoefficient, reductionR, seismicCoefficient, staticScope, storeyForces, systemRefusal } from '../nch433-spectrum';
import { REGIONS, comuna, comunasOf } from '../nch433-comunas';

const present = (...s: string[]) => Object.fromEntries(s.map((x) => [x, true])) as CombinationInputs['present'];
const labels = (ci: Partial<CombinationInputs>) => clStrength(ci as CombinationInputs).combinations.map((c) => c.label);

describe('NCh 1537:2009', () => {
  it('Tabla 4: the loads of each use as printed', () => {
    expect(clOccupancies()).toHaveLength(55);
    const q = (key: string) => { const o = findClOccupancy(key)!; return [o.uniformKNm2, o.concentratedKN]; };
    expect(q('cl_dwellings')).toEqual([2, null]);
    expect(q('cl_offices')).toEqual([2.5, null]);
    expect(q('cl_officesPublic')).toEqual([5, 9]);
    expect(q('cl_classrooms')).toEqual([3, 4.5]);
    expect(q('cl_libraryStacks')).toEqual([5, 4.5]);
    expect(q('cl_industryHeavy')).toEqual([12, 13.5]);
    expect(q('cl_theatreStages')).toEqual([7, null]);
    expect(q('cl_courts')).toEqual([5, 1.35]);
    expect(q('cl_sidewalks')).toEqual([12, 36]);
    expect(clOccupancies().filter((o) => o.category === 'roof').map((o) => o.uniformKNm2)).toEqual([2, 5]);
    expect(clStorage().size).toBe(5);
    expect([clCrowded().has('cl_dwellings'), clCrowded().has('cl_offices'), clCrowded().has('cl_storageLight'), clCrowded().has('cl_diningRooms')]).toEqual([false, false, true, true]);
  });

  it('Tabla 2: L/Lo by KLL and the tributary area, to the two decimals it prints', () => {
    const factor = (elementKind: 'interiorColumn' | 'interiorBeam' | 'other', at: number) =>
      reduceCl({ loKNm2: 2, tributaryAreaM2: at, elementKind, floorsSupported: 2, slab: elementKind === 'other' ? { kind: 'other' } : undefined, passengerGarage: false, publicAssembly: false, noReduction: false }).lKNm2 / 2;
    const table: Array<[number, number | null, number, number]> = [[10, null, 1, 0.97], [20, null, 0.97, 0.76], [25, null, 0.9, 0.71], [30, null, 0.84, 0.67], [40, 0.97, 0.76, 0.61], [50, 0.9, 0.71, 0.57], [60, 0.84, 0.67, 0.55], [80, 0.76, 0.61, 0.51], [90, 0.73, 0.59, 0.49]];
    for (const [at, one, two, four] of table) {
      if (one !== null) expect(factor('other', at), `KLL 1, ${at}`).toBeCloseTo(one, 2);
      expect(Math.abs(factor('interiorBeam', at) - two), `KLL 2, ${at}`).toBeLessThan(0.0051);
      expect(Math.abs(factor('interiorColumn', at) - four), `KLL 4, ${at}`).toBeLessThan(0.0051);
    }
  });

  it('8.1: public places up to 5 kN/m² and parking keep their load; heavy loads give 20 % at most over two floors', () => {
    const r = (key: string, floorsSupported: number) => {
      const o = findClOccupancy(key)!;
      return reduceCl({ loKNm2: o.uniformKNm2!, tributaryAreaM2: 100, elementKind: 'interiorColumn', floorsSupported, passengerGarage: o.assemblyKind === 'passengerGarage', publicAssembly: o.assemblyKind === 'publicAssembly', noReduction: o.noReduction === true });
    };
    expect(r('cl_diningRooms', 3)).toMatchObject({ lKNm2: 5, reason: { key: 'loads.cl.reduction.assembly' } });
    expect(r('cl_parkingLight', 1)).toMatchObject({ lKNm2: 3, reason: { key: 'loads.cl.reduction.garage' } });
    expect(r('cl_parkingLight', 2)).toMatchObject({ lKNm2: expect.closeTo(2.4, 12), reason: { key: 'loads.cl.reduction.garageMulti' } });
    expect(r('cl_storageLight', 1)).toMatchObject({ lKNm2: 6, reason: { key: 'loads.cl.reduction.heavy' } });
    expect(r('cl_storageLight', 2).lKNm2).toBeCloseTo(4.8, 12);
    expect(r('cl_parkingHeavy', 3)).toMatchObject({ lKNm2: 12, reason: { key: 'loads.cl.reduction.notPermitted' } });
  });

  it('Tabla 3: the maintenance roof by slope and area, every printed cell', () => {
    const areas = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50];
    const rows: Record<number, number[]> = {
      0: [1, 1, 1, 1, 0.8, 0.76, 0.72, 0.68, 0.64, 0.6],
      20: [0.51, 0.49, 0.47, 0.45, 0.43, 0.41, 0.38, 0.36, 0.34, 0.32],
      30: Array(10).fill(0.3),
    };
    for (const [f, row] of Object.entries(rows)) areas.forEach((atM2, i) => {
      expect(Math.abs(clRoofLive({ weight: 'light', atM2, slopePercent: Number(f) }).lr - row[i]!), `F ${f}, ${atM2} m²`).toBeLessThan(0.0051);
    });
  });

  it('5.2.1 b): partitions at least 0.70, none from 4.0 up', () => {
    expect(clPartition(2, 0)).toMatchObject({ qKNm2: 0, exempt: false });
    expect(clPartition(2, 0.5)).toMatchObject({ qKNm2: 0.7, message: { key: 'loads.cl.partition.belowMinimum' } });
    expect(clPartition(3.9, 1)).toMatchObject({ qKNm2: 1 });
    expect(clPartition(4, 1)).toMatchObject({ qKNm2: 0, exempt: true });
  });
});

describe('NCh 3171:2017', () => {
  it('9.1.1 with every action, loads that may not act kept', () => {
    expect(labels({ present: present('L', 'Lr', 'S', 'W', 'E'), maxLoKNm2: 2, notActing: false })).toEqual([
      '1.4 D', '1.2 D + 1.6 L + 0.5 Lr', '1.2 D + 1.6 L + 0.5 S',
      '1.2 D + 1.6 Lr + 0.5 L', '1.2 D + 1.6 Lr + 0.8 W', '1.2 D + 1.6 S + 0.5 L', '1.2 D + 1.6 S + 0.8 W',
      '1.2 D + 1.6 W + 0.5 L + 0.5 Lr', '1.2 D + 1.6 W + 0.5 L + 0.5 S',
      '1.2 D + 1.4 E + 0.5 L + 0.2 S', '0.9 D + 1.6 W', '0.9 D + 1.4 E',
    ]);
  });
  it('exception a): L stays at 1.0 over 5 kN/m² and in parking or public assembly', () => {
    expect(labels({ present: present('L', 'E'), maxLoKNm2: 5 })).toContain('1.2 D + 1.4 E + 0.5 L');
    expect(labels({ present: present('L', 'E'), maxLoKNm2: 6 })).toContain('1.2 D + 1.4 E + 1.0 L');
    expect(labels({ present: present('L', 'E'), maxLoKNm2: 2, hasGarageOrPublicAssembly: true })).toContain('1.2 D + 1.4 E + 1.0 L');
  });
  it('9.2.1 for the service checks, and no F, H or T', () => {
    expect(clService({ present: present('L', 'Lr') }).map((c) => c.label)).toEqual(['1.0 D', '1.0 D + 1.0 L', '1.0 D + 1.0 Lr', '1.0 D + 0.75 L + 0.75 Lr']);
    expect(() => clStrength({ present: present('L', 'H') } as CombinationInputs)).toThrow(EngineMessageError);
  });
});

describe('NCh 432:2025', () => {
  it('Tabla 1: V by latitude and altitude, with the pressure it prints beside, 0.613 V²', () => {
    const at = (lat: number, alt: number) => continentZone(lat, alt);
    expect([at(18.48, 5), at(18.2, 3500), at(29.5, 28), at(28.5, 1600), at(33.45, 570), at(33.45, 2700), at(36.8, 12), at(39.8, 700), at(41.47, 100), at(53.16, 30)].map((z) => `${z!.zone} ${z!.v}`))
      .toEqual(['I-A 27', 'I-B 30', 'II-A 27', 'II-B 35', 'III-A 34', 'III-B 35', 'III-A 34', 'IV-B 40', 'V 40', 'VI 44']);
    for (const [v, p0] of [[27, 447], [30, 552], [34, 709], [35, 751], [37, 839], [40, 981], [44, 1187], [32, 628], [50, 1533], [60, 2207]] as const) expect(Math.abs(0.613 * v * v - p0)).toBeLessThan(0.6);
    expect(at(29.9, 28)).toMatchObject({ zone: 'III-A', v: 34 });
    expect(at(17.2, 0)).toBeUndefined();
    expect(at(56.9, 0)).toBeUndefined();
  });
  it('the islands and Antarctica have their own speed; a site study its own', () => {
    expect(basicSpeed({ place: 'easterIsland' })!.v).toBe(32);
    expect(basicSpeed({ place: 'juanFernandez' })!.v).toBe(50);
    expect(basicSpeed({ place: 'antarctica' })!.v).toBe(60);
    expect(basicSpeed({ place: 'site', V: 42 })!.v).toBe(42);
    expect(basicSpeed({ place: 'site' })).toBeUndefined();
    expect(basicSpeed({ latitudeS: 33 })).toBeUndefined();
  });
  it('Tabla 5: Kz for each exposure, to the two decimals it prints', () => {
    for (const [e, z, k] of [['B', 5, 0.71], ['B', 10, 0.71], ['B', 12, 0.74], ['B', 20, 0.85], ['C', 0, 0.87], ['C', 5, 0.87], ['C', 6, 0.9], ['C', 8, 0.95], ['C', 10, 1], ['C', 20, 1.15], ['D', 2, 0.9], ['D', 4, 1.01], ['D', 5, 1.05], ['D', 10, 1.19], ['D', 20, 1.34]] as const) {
      expect(Math.abs(kz(z, e) - k), `${e} at ${z} m`).toBeLessThan(0.0066);
    }
    expect(kz(5000, 'C')).toBeCloseTo(kz(EXPOSURE.C.zg, 'C'), 12);
  });
  it('5.8.2: qz = 0.613 I Kz Kzt Ke V², Kd with it', () => {
    expect(velocityPressure(10, { V: 34, importance: 1.15, exposure: 'C', kzt: 1.2, ke: 0.95 })).toBeCloseTo(0.613 * 1.15 * kz(10, 'C') * 1.2 * 0.95 * 34 * 34 * 0.85, 9);
    expect(groundElevationKe(0)).toBe(1);
    expect(groundElevationKe(2000)).toBeCloseTo(0.788, 3);
  });
});

describe('NCh 431:2010', () => {
  it('Tabla 1 is whole and grows with the altitude in every band', () => {
    expect(PG).toHaveLength(ALTITUDES.length);
    for (const row of PG) expect(row).toHaveLength(LATITUDES.length - 1);
    for (let c = 0; c < LATITUDES.length - 1; c++) {
      const column = PG.map((r) => r[c]!).filter((v) => v !== null);
      for (let i = 1; i < column.length; i++) expect(column[i]!, `band ${c}`).toBeGreaterThanOrEqual(column[i - 1]!);
    }
  });
  it('reads a site, the coast, and says when the table prints nothing', () => {
    expect(groundSnow(33.45, 570)).toEqual({ pg: 0.25 });
    expect(groundSnow(33.35, 2850)).toEqual({ pg: 8.8 });
    expect(groundSnow(36.9, 1650)).toEqual({ pg: 14.5 });
    expect(groundSnow(54.8, 20)).toEqual({ pg: 0.5 });
    expect(groundSnow(20.2, 10)).toEqual({ pg: 0 });
    expect(groundSnow(33.0, 10, true)).toEqual({ pg: 0 });
    expect(groundSnow(33.0, 400, true)).toEqual({ pg: 0.25 });
    expect(groundSnow(35, 2700)).toEqual({ missing: 'noInformation' });
    expect(groundSnow(16, 100)).toEqual({ missing: 'outside' });
  });
  it('on the line between two bands or two rows it takes the larger value', () => {
    expect(groundSnow(34, 1600)).toEqual({ pg: 7 });
    expect(groundSnow(33, 1500)).toEqual({ pg: 3 });
  });
  it('5.1, 5.2 and 6.1: pf, its least value on a low slope, and ps', () => {
    const base = { ce: 1, ct: 1, category: 'II', slippery: false, simpleRafters: false, W: 10 } as const;
    expect(roofSnow({ ...base, pg: 2, roof: 'mono', slopeDeg: 30 })).toMatchObject({ pf: expect.closeTo(1.4, 12), pm: null, cs: 1, balanced: expect.closeTo(1.4, 12) });
    expect(roofSnow({ ...base, pg: 1, roof: 'mono', slopeDeg: 5 })).toMatchObject({ pfComputed: expect.closeTo(0.7, 12), pm: 1, pf: 1, rain: 0 });
    expect(roofSnow({ ...base, pg: 2, roof: 'mono', slopeDeg: 5, category: 'IV' }).pf).toBeCloseTo(1.68, 12);
    expect(roofSnow({ ...base, pg: 2, roof: 'mono', slopeDeg: 5, category: 'IV' }).pm).toBeCloseTo(1.152, 12);
    expect(roofSnow({ ...base, pg: 0.25, roof: 'mono', slopeDeg: 0.5 })).toMatchObject({ pf: 0.25, rain: 0.25, balanced: 0.5 });
    expect(roofSnow({ ...base, pg: 2, roof: 'multiple', slopeDeg: 45 }).cs).toBe(1);
  });
  it('5.2 and 8.2: the slope under which a gable is low', () => {
    expect(gableThreshold(10)).toBeCloseTo(2.63, 12);
    expect(gableThreshold(20)).toBe(2.38);
    expect([isLowSlope('mono', 14, 10), isLowSlope('gable', 14, 10), isLowSlope('gable', 2, 20)]).toEqual([true, false, true]);
  });
  it('8.2: unbalanced gable, the short roof with simple rafters and the long one with its drift', () => {
    const base = { ce: 1, ct: 1, category: 'II', slippery: false, roof: 'gable', pg: 2 } as const;
    expect(roofSnow({ ...base, slopeDeg: 20, W: 5, simpleRafters: true }).unbalanced).toMatchObject({ windward: 0, leeward: 2, surcharge: 0, width: 0 });
    const u = roofSnow({ ...base, slopeDeg: 20, W: 12, simpleRafters: false }).unbalanced!;
    const S = 1 / Math.tan((20 * Math.PI) / 180), hd = driftHeight(2, 12), gamma = 0.426 * 2 + 2.2;
    expect(u.windward).toBeCloseTo(0.3 * 1.4, 12);
    expect(u.surcharge).toBeCloseTo((hd * gamma) / Math.sqrt(S), 12);
    expect(u.width).toBeCloseTo((8 * Math.sqrt(S) * hd) / 3, 12);
    expect(roofSnow({ ...base, slopeDeg: 75, W: 12, simpleRafters: false }).unbalanced).toBeNull();
    expect(roofSnow({ ...base, slopeDeg: 1, W: 12, simpleRafters: false }).unbalanced).toBeNull();
  });
  it('Figura 4: hd grows with the fetch and the snow, inside the curves and past them', () => {
    let last = 0;
    for (const pg of [0.5, 1, 2, 4, 6, 10, 16]) { const h = driftHeight(pg, 30); expect(h).toBeGreaterThan(last); last = h; }
    last = 0;
    for (const lu of [7.5, 15, 30, 60, 120, 200]) { const h = driftHeight(6, lu); expect(h).toBeGreaterThan(last); last = h; }
  });
});

describe('NCh 433:2026', () => {
  it('Tabla 1: 343 communes in 16 regions, each in a zone', () => {
    expect(REGIONS).toHaveLength(16);
    expect(REGIONS.flatMap((r) => comunasOf(r))).toHaveLength(343);
    const zone = (k: string) => comuna(k)?.zone;
    expect([zone('Metropolitana de Santiago/Santiago'), zone('Valparaíso/Valparaíso'), zone('Biobío/Concepción'), zone('Metropolitana de Santiago/Melipilla'), zone('Magallanes y de la Antártica Chilena/Punta Arenas'), zone('Magallanes y de la Antártica Chilena/Primavera')]).toEqual([2, 3, 3, 3, 3, 1]);
    for (const absent of ['Antofagasta/Ollagüe', 'Atacama/Freirina', 'Valparaíso/Santiago', 'constructor/toString', '', 'Valparaíso']) expect(comuna(absent), absent).toBeUndefined();
  });
  it('Tabla 9: the maximum of C by R, and the least A0 S/6', () => {
    expect([2, 3, 4, 5.5, 6, 7].map((r) => maxCoefficient(r, 1, 1))).toEqual([0.9, 0.6, 0.55, 0.4, 0.35, 0.35]);
    expect(maxCoefficient(5, 1, 1)).toBeCloseTo(2.5 / 5.8, 12);
    expect(minCoefficient(1.2, 0.3)).toBeCloseTo(0.06, 12);
  });
  it('6.2.3.1: C between its limits, and Cmax without a period', () => {
    const at = (t?: number) => seismicCoefficient({ r: 7, site: SITE.D, a0: 0.3, t });
    expect(at()).toMatchObject({ c: 0.35 * 1.2 * 0.3, raw: null, governs: 'maximum' });
    expect(at(0.3)).toMatchObject({ governs: 'maximum' });
    expect(at(1.2).c).toBeCloseTo(((2.75 * 1.2 * 0.3) / 7) * (0.85 / 1.2) ** 1.8, 12);
    expect(at(1.2).governs).toBe('period');
    expect(at(3)).toMatchObject({ governs: 'minimum', c: expect.closeTo(0.06, 12) });
    let last = Infinity;
    for (let t = 0.05; t < 4; t += 0.05) { const { c } = at(t); expect(c).toBeLessThanOrEqual(last + 1e-12); last = c; }
  });
  it('6.2.5: the storey forces add up to Q0 and match the expression by hand', () => {
    const levels = [{ h: 3, w: 100 }, { h: 6, w: 100 }, { h: 9, w: 80 }];
    const f = storeyForces(levels, 50);
    const a = [1 - Math.sqrt(2 / 3), Math.sqrt(2 / 3) - Math.sqrt(1 / 3), Math.sqrt(1 / 3)];
    const sum = a[0]! * 100 + a[1]! * 100 + a[2]! * 80;
    [100, 100, 80].forEach((w, i) => expect(f[i]!).toBeCloseTo((a[i]! * w * 50) / sum, 10));
    storeyForces([...levels].reverse(), 50).reverse().forEach((v, i) => expect(v).toBeCloseTo(f[i]!, 12));
  });
  it('6.3.4: α = 1 at T = 0 and the elastic spectrum over R*, whose limit is R0', () => {
    expect(amplification(0, SITE.C)).toBe(1);
    expect(amplification(SITE.C.t0, SITE.C)).toBeCloseTo(2.75, 12);
    expect(reductionR(0, SITE.C, 11)).toBe(1);
    expect(reductionR(1e6, SITE.C, 11)).toBeCloseTo(12, 3);
    expect(designSpectrum(0.4, { tStar: 0.8, site: SITE.C, r0: 11, a0: 0.4, importance: 1.2 })).toBeCloseTo((1.2 * 1.05 * 0.4 * 2.75) / (1 + 0.8 / (0.04 + 0.8 / 11)), 12);
  });
  it('Tabla 5: R, R0, the drift and the limits of its notes', () => {
    expect(new Set(SYSTEMS.map((s) => s.key)).size).toBe(31);
    expect(findSystem('rcSpecialWalls')).toMatchObject({ r: 7, r0: 11, drift: 0.002 });
    expect(findSystem('steelScbf')).toMatchObject({ r: 5.5, r0: 8, drift: 0.0025 });
    expect(findSystem('other')).toMatchObject({ r: 2, r0: null });
    const omf = findSystem('steelOmf')!, s240 = findSystem('coldFormedS240')!;
    expect([systemRefusal(omf, 2, 15), systemRefusal(omf, 3, 9), systemRefusal(omf, 1, 16), systemRefusal(s240, 3, 12), systemRefusal(s240, 4, 11)]).toEqual([false, true, true, false, true]);
  });
  it('6.2.1: where the static analysis applies', () => {
    const at = (over: Partial<Parameters<typeof staticScope>[0]>) => staticScope({ zone: 3, category: 'II', levels: 5, heightM: 15, periods: [], ...over });
    expect(at({})).toBe('allowed');
    expect(at({ heightM: 21 })).toBe('notAllowed');
    expect(at({ levels: 8, heightM: 24 })).toBe('conditional');
    expect(at({ levels: 8, heightM: 24, periods: [0.7] })).toBe('notAllowed');
    expect(at({ levels: 8, heightM: 24, periods: [0.5] })).toBe('conditional');
    expect(at({ levels: 16, heightM: 45 })).toBe('notAllowed');
    expect(at({ levels: 16, heightM: 45, zone: 1 })).toBe('allowed');
    expect(at({ levels: 16, heightM: 45, zone: 1, category: 'III' })).toBe('notAllowed');
  });
});
