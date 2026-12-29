import { describe, expect, it } from 'vitest';
import { t } from '../../../i18n';
import { PROVINCES, ZONES, districtsOf, placeKey, seismicPlaceOf, windPlaceOf, windPlacesOf } from '../places';
import { areaOf, areaReduction, findVnOccupancy, floorsReduction, longTermShare, reduceVn, vnOccupancies, vnPartition, vnRoofLive } from '../tcvn-loads';
import { flexibleGust, kz } from '../tcvn-wind';

describe('QCVN 02:2022 places', () => {
  it('63 provinces, 334 wind rows and 705 districts, each with its values', () => {
    expect(PROVINCES).toHaveLength(63);
    const wind = PROVINCES.flatMap((p) => windPlacesOf(p).map((d) => windPlaceOf(placeKey(p, d))!));
    const seismic = PROVINCES.flatMap((p) => districtsOf(p).map((d) => seismicPlaceOf(placeKey(p, d))!));
    expect([wind.length, seismic.length]).toEqual([334, 705]);
    expect(PROVINCES.filter((p) => !windPlacesOf(p).length || !districtsOf(p).length)).toEqual([]);
    expect(wind.every((w) => w.w0 >= 0.65 && w.w0 <= 1.85 && w.v3s50 >= 36 && w.v3s50 <= 61)).toBe(true);
    expect(seismic.every((s) => s.agR > 0 && s.agR < 0.25)).toBe(true);
  });
  it('zones, accelerations and spectra read in the tables', () => {
    expect(ZONES.II).toMatchObject({ w0: 0.95, v3s50: 44 });
    expect(seismicPlaceOf('Hà Nội/Quận Ba Đình')).toMatchObject({ agR: 0.1, spectrumType: 1 });
    expect(new Set(districtsOf('Hồ Chí Minh').map((d) => seismicPlaceOf(placeKey('Hồ Chí Minh', d))!.agR))).toEqual(new Set([0.06]));
    expect(seismicPlaceOf(placeKey('Hồ Chí Minh', districtsOf('Hồ Chí Minh')[0]!))!.spectrumType).toBe(2);
    expect(PROVINCES.filter((p) => seismicPlaceOf(placeKey(p, districtsOf(p)[0]!))!.spectrumType === 2)).toHaveLength(25);
  });
  it('a name the tables do not hold gives nothing', () => {
    for (const key of [undefined, '', 'Hà Nội', '/x', 'constructor/name', 'Hà Nội/constructor']) {
      expect(windPlaceOf(key)).toBeUndefined();
      expect(seismicPlaceOf(key)).toBeUndefined();
    }
  });
});

describe('TCVN 2737:2023 live loads', () => {
  it('Table 4', () => {
    const q = (key: string) => { const o = findVnOccupancy(key)!; return o.uniformKNm2; };
    expect([q('vn_A1'), q('vn_B1'), q('vn_D1'), q('vn_D2')]).toEqual([1.5, 2, 4, 5]);
    expect(new Set(vnOccupancies().map((o) => o.key)).size).toBe(vnOccupancies().length);
    expect(vnOccupancies().filter((o) => t(o.labelKey) === o.labelKey)).toEqual([]);
    expect(vnOccupancies().every((o) => areaOf(o.key) !== undefined)).toBe(true);
  });
  it('6.7 and 6.8: ψ1 = 0.4 + 0.6/√(A/9), ψ2 = 0.5 + 0.5/√(A/36), and the floors over √n', () => {
    expect(areaReduction('A', 9)).toBe(1);
    expect(areaReduction('A', 36)).toBeCloseTo(0.7, 12);
    expect(areaReduction('A', 144)).toBe(0.6);
    expect(areaReduction('C', 36)).toBe(1);
    expect(areaReduction('C', 144)).toBeCloseTo(0.75, 12);
    expect(areaReduction('E', 500)).toBe(1);
    expect(floorsReduction('A', 36, 4)).toBeCloseTo(0.55, 12);
    expect(floorsReduction('C', 144, 4)).toBeCloseTo(0.625, 12);
    expect(floorsReduction('A', 36, 1)).toBe(areaReduction('A', 36));
  });
  it('a column counts its floors, a beam does not and a slab is not reduced', () => {
    const base = { loKNm2: 2, tributaryAreaM2: 36, floorsSupported: 4, occupancyKey: 'vn_B1' } as const;
    expect(reduceVn({ ...base, elementKind: 'interiorColumn' }).lKNm2).toBeCloseTo(1.1, 12);
    expect(reduceVn({ ...base, elementKind: 'interiorBeam' }).lKNm2).toBeCloseTo(1.4, 12);
    expect(reduceVn({ ...base, elementKind: 'interiorBeam', slab: {} }).lKNm2).toBe(2);
    expect(reduceVn({ ...base, elementKind: 'interiorColumn', occupancyKey: 'vn_E1' }).lKNm2).toBe(2);
  });
  it('partitions from 1 kN/m², the roof out of use at 0.3 and the long-term shares of 8.3.3', () => {
    expect([0, 0.5, 1.4].map((q) => vnPartition(2, q).qKNm2)).toEqual([0, 1, 1.4]);
    expect(vnRoofLive()).toMatchObject({ lr: 0.3 });
    expect(['vn_A1', 'vn_E1', 'vn_F', 'vn_B5', undefined].map(longTermShare)).toEqual([0.35, 1, 0.6, 0, 0]);
  });
});

describe('TCVN 2737:2023 wind factors', () => {
  it('Table 9', () => {
    const at = (z: number) => (['A', 'B', 'C'] as const).map((x) => Math.round(kz(z, x) * 100) / 100);
    expect(at(10)).toEqual([1.18, 1, 0.72]);
    expect(at(100)).toEqual([1.76, 1.63, 1.39]);
    expect(kz(20, 'B')).toBeCloseTo(1.16, 2);
    expect(kz(1, 'B')).toBe(kz(4.57, 'B'));
    expect(kz(900, 'A')).toBe(1.99);
  });
  it('Gf within 1.5 % of the worked example of the ASCE 7 commentary, whose exposure B is terrain C with constants rounded otherwise', () => {
    expect(flexibleGust({ h: 182.88, b: 30.48, d: 30.48, n1: 0.2, beta: 0.01, terrain: 'C', v3s50: 51.4 }) / 1.162 - 1).toBeCloseTo(0.0104, 3);
  });
  it.each([
    [50, 30, 40, 0.44, 0.95], [50, 40, 30, 0.4, 0.96], [100, 30, 40, 0.24, 1.03], [100, 40, 30, 0.22, 1.05],
  ])('Gf within 3 %% of the guide of IBST, examples 17 and 18: h = %d m, b = %d m, d = %d m, n1 = %d Hz', (h, b, d, n1, gf) => {
    expect(Math.abs(flexibleGust({ h, b, d, n1, beta: 0.02, terrain: 'B', v3s50: 44 }) / gf - 1)).toBeLessThan(0.031);
  });
});
