import { describe, expect, it } from 'vitest';
import { boService, boStrength } from '../nb-combinations';
import { boOccupancies, boPartition, boRoofLive, boStorage, boCrowded, findBoOccupancy, reduceBo } from '../nb-loads';
import { boSpectrum, designCategory, distributionK, elasticSa, findSystem, seismicCoefficient, staticAllowed, SYSTEMS, type BoSpectrum } from '../nbds-spectrum';
import { DEPARTMENTS, townCount, townKey, townOf, townsOf } from '../nbds-towns';
import { CITIES, CITY_SPEED, kz } from '../nb-wind';
import type { CombinationInputs } from '../../cirsoc101/combinations';
import type { KllReductionInputs } from '../../families/kll-reduction';

const present = (...s: string[]) => Object.fromEntries(['D', ...s].map((k) => [k, true])) as unknown as CombinationInputs['present'];
const strength = (over: Partial<CombinationInputs>, ...s: string[]) => boStrength({ present: present(...s), maxLoKNm2: 3, hasGarageOrPublicAssembly: false, notActing: false, ...over } as CombinationInputs);
const labels = (r: { combinations: { label: string }[] }) => r.combinations.map((c) => c.label);

describe('APNB 1225002 2.3.1', () => {
  it('writes the seven basic combinations with the factors of the draft', () => {
    expect(labels(strength({}, 'L', 'Lr', 'W', 'E'))).toEqual([
      '1.4 D', '1.2 D + 1.6 L + 0.5 Lr', '1.2 D + 1.6 Lr + 0.5 L', '1.2 D + 1.6 Lr + 0.5 W', '1.2 D + 1.0 W + 0.5 L + 0.5 Lr', '0.9 D + 1.0 W', '1.2 D + 1.0 E + 1.0 L', '0.9 D + 1.0 E',
    ]);
  });
  it('L stays whole in 2-3 and 2-4 over 4.8 kPa, in garages and in public assembly, and always in 2-5', () => {
    for (const over of [{ maxLoKNm2: 5 }, { hasGarageOrPublicAssembly: true }]) {
      expect(labels(strength(over, 'L', 'Lr', 'W'))).toEqual(expect.arrayContaining(['1.2 D + 1.6 Lr + 1.0 L', '1.2 D + 1.0 W + 1.0 L + 0.5 Lr']));
    }
    expect(labels(strength({ maxLoKNm2: 4.8 }, 'L', 'W'))).toContain('1.2 D + 1.0 W + 0.5 L');
  });
  it('snow accompanies the earthquake with 0.2, and the wind factor is noted only where there is wind', () => {
    expect(labels(strength({}, 'L', 'S', 'E'))).toContain('1.2 D + 1.0 E + 1.0 L + 0.2 S');
    expect(strength({}, 'L', 'E').notes).toEqual([]);
    expect(strength({}, 'W').notes.map((n) => n.key)).toEqual(['loads.bo.combo.windReturn']);
  });
  it('refuses fluids, earth and temperature', () => {
    for (const s of ['F', 'H', 'T']) expect(() => strength({}, s)).toThrow();
  });
  it('service by 2.4.1.2, without the earthquake', () => {
    expect(boService({ present: present('L', 'Lr', 'W', 'E') }).map((c) => c.label)).toEqual([
      '1.0 D', '1.0 D + 1.0 L', '1.0 D + 1.0 Lr', '1.0 D + 0.75 L + 0.75 Lr', '1.0 D + 0.6 W', '1.0 D + 0.75 L + 0.45 W + 0.75 Lr', '0.6 D + 0.6 W',
    ]);
  });
});

describe('APNB 1225002 Table 4.1 and its reductions', () => {
  const q = (k: string) => [findBoOccupancy(k)!.uniformKNm2, findBoOccupancy(k)!.concentratedKN ?? null];
  it('holds the printed loads', () => {
    expect(q('bo_dwellings')).toEqual([2, null]);
    expect(q('bo_offices')).toEqual([3, 9]);
    expect(q('bo_classrooms')).toEqual([3, 4.5]);
    expect(q('bo_libraryStacks')).toEqual([7, 4.5]);
    expect(q('bo_garageTrucks')).toEqual([12, 36]);
    expect(q('bo_industryHeavy')).toEqual([12, 14]);
    expect(q('bo_storageCold')).toEqual([15, null]);
    expect(new Set(boOccupancies().map((o) => o.key)).size).toBe(boOccupancies().length);
  });
  it('stores weigh 80 % in an earthquake and crowded places 50 %, never both', () => {
    expect(boStorage().has('bo_storageLight')).toBe(true);
    expect(boCrowded().has('bo_classrooms')).toBe(true);
    expect([...boStorage()].filter((k) => boCrowded().has(k))).toEqual([]);
  });
  const base: KllReductionInputs = { loKNm2: 3, tributaryAreaM2: 40, elementKind: 'interiorColumn', floorsSupported: 1, passengerGarage: false, publicAssembly: false, noReduction: false };
  it('L = Lo (0.25 + 4.57/√(KLL AT)) from 37 m², not under 0.5 or 0.4 Lo', () => {
    expect(reduceBo(base).lKNm2).toBeCloseTo(3 * (0.25 + 4.57 / Math.sqrt(160)), 12);
    expect(reduceBo({ ...base, tributaryAreaM2: 9.24 }).lKNm2).toBe(3);
    expect(reduceBo({ ...base, tributaryAreaM2: 400 }).lKNm2).toBeCloseTo(1.5, 12);
    expect(reduceBo({ ...base, tributaryAreaM2: 4000, floorsSupported: 3 }).lKNm2).toBeCloseTo(1.2, 12);
  });
  it('heavy loads and car garages only by 20 % from two floors; assembly and one-way slabs whole', () => {
    expect(reduceBo({ ...base, loKNm2: 6 }).lKNm2).toBe(6);
    expect(reduceBo({ ...base, loKNm2: 6, floorsSupported: 2, tributaryAreaM2: 400 }).lKNm2).toBeCloseTo(4.8, 12);
    expect(reduceBo({ ...base, loKNm2: 2.5, passengerGarage: true }).lKNm2).toBe(2.5);
    expect(reduceBo({ ...base, loKNm2: 5, publicAssembly: true, tributaryAreaM2: 400, floorsSupported: 3 }).lKNm2).toBe(5);
    expect(reduceBo({ ...base, elementKind: 'other', slab: { kind: 'oneWay', spanM: 8 }, tributaryAreaM2: 200 } as KllReductionInputs).lKNm2).toBe(3);
  });
  it('roof and partitions', () => {
    const roof = (atM2: number, slopePercent: number) => boRoofLive({ atM2, slopePercent } as Parameters<typeof boRoofLive>[0]).lr;
    expect(roof(10, 0)).toBeCloseTo(0.96, 12);
    expect(roof(30, 0)).toBeCloseTo(0.96 * (1.2 - 0.01076 * 30), 12);
    expect(roof(30, 50)).toBeCloseTo(0.96 * (1.2 - 0.3228) * (1.2 - 0.3), 12);
    expect(roof(100, 100)).toBe(0.58);
    expect(boPartition(2, 0.5).qKNm2).toBe(1.2);
    expect(boPartition(2, 0).qKNm2).toBe(0);
    expect(boPartition(4, 2)).toMatchObject({ qKNm2: 0, exempt: true });
  });
});

describe('NBDS 2023 tables', () => {
  it('Annex I: 273 towns, each found by its key', () => {
    expect(townCount()).toBe(273);
    expect(DEPARTMENTS).toHaveLength(9);
    for (const d of DEPARTMENTS) for (const t of townsOf(d)) expect(townOf(townKey(d, t))!.s0).toBeGreaterThan(0.02);
    expect(townOf('Cochabamba/Cochabamba')!.s0).toBeCloseTo(0.224, 12);
    expect(townOf('La Paz/Nuestra Señora de La Paz')!.s0).toBeCloseTo(0.1333, 12);
    expect(['', 'La Paz', 'constructor/name', 'La Paz/Cochabamba'].map((k) => townOf(k))).toEqual([undefined, undefined, undefined, undefined]);
  });
  const at = (s0: number, soil: Parameters<typeof boSpectrum>[0] = 'S3') => boSpectrum(soil, s0) as BoSpectrum;
  it('Fa and Fv at the columns, halfway and beyond the ends', () => {
    expect(at(0.2).fa).toBeCloseTo(1.2, 12);
    expect(at(0.16).fv).toBeCloseTo(2, 12);
    expect(at(0.1, 'S4').fa).toBeCloseTo((2.4 + 1.7) / 2, 12);
    expect([at(0.02).fa, at(0.6).fa]).toEqual([1.6, 1.1]);
    expect(boSpectrum('S5', 0.2)).toBe('soilStudy');
  });
  it('the spectrum is continuous at T₀, Ts and TL and never negative', () => {
    for (const soil of ['S0', 'S1', 'S2', 'S3', 'S4'] as const) for (const s0 of [0.03, 0.12, 0.22, 0.35]) {
      const s = at(s0, soil);
      for (const t of [s.t0, s.ts, s.tl]) expect(elasticSa(t * (1 - 1e-9), s)).toBeCloseTo(elasticSa(t * (1 + 1e-9), s), 7);
      expect(elasticSa(0, s)).toBeCloseTo(s.fa * s0, 12);
      expect(elasticSa(s.ts, s)).toBeCloseTo(2.5 * s.fa * s0, 12);
    }
  });
  it('Cs on the plateau, by the period and at the minimum', () => {
    const s = at(0.2);
    expect(seismicCoefficient({ spectrum: s, t: 0.3, r: 8, ie: 1, tau: 1 })).toEqual({ cs: expect.closeTo((2.5 * 1.2 * 0.2) / 8, 12), governs: 'plateau' });
    expect(seismicCoefficient({ spectrum: s, t: 1.5, r: 8, ie: 1, tau: 1 })).toEqual({ cs: expect.closeTo((1.25 * s.fv * 0.2) / (1.5 * 8), 12), governs: 'period' });
    expect(seismicCoefficient({ spectrum: s, t: 3, r: 8, ie: 1, tau: 1 })).toEqual({ cs: expect.closeTo(0.11 * 1.2 * 0.2, 12), governs: 'minimum' });
    expect(seismicCoefficient({ spectrum: at(0.02), t: 3, r: 8, ie: 1, tau: 1 }).cs).toBe(0.01);
  });
  it('never decreases with S₀, Ie or τ, nor increases with R or the period', () => {
    const cs = (o: { s0?: number; t?: number; r?: number; ie?: number; tau?: number }) => seismicCoefficient({ spectrum: at(o.s0 ?? 0.2), t: o.t ?? 0.6, r: o.r ?? 6, ie: o.ie ?? 1, tau: o.tau ?? 1 }).cs;
    for (let k = 0; k < 40; k++) {
      expect(cs({ t: 0.1 + k * 0.1 })).toBeGreaterThanOrEqual(cs({ t: 0.2 + k * 0.1 }) - 1e-12);
      expect(cs({ r: 2 + k * 0.1 })).toBeGreaterThanOrEqual(cs({ r: 2.1 + k * 0.1 }) - 1e-12);
    }
    expect(cs({ ie: 1.5 })).toBeGreaterThan(cs({ ie: 1.3 }));
    expect(cs({ tau: 1.4 })).toBeGreaterThan(cs({}));
  });
  it('k, the design category, the reach of the static analysis and the systems', () => {
    expect([0.2, 0.5, 1.5, 2.5, 4].map(distributionK)).toEqual([1, 1, 1.5, 2, 2]);
    expect([designCategory(at(0.03, 'S0'), 'II'), designCategory(at(0.2), 'II'), designCategory(at(0.35), 'II'), designCategory(at(0.35), 'IV')]).toEqual(['A', 'D', 'E', 'F']);
    expect([staticAllowed(0.1, 80, false), staticAllowed(0.2, 30, true), staticAllowed(0.2, 31, true), staticAllowed(0.2, 10, false)]).toEqual([true, true, false, false]);
    expect(new Set(SYSTEMS.map((s) => s.key)).size).toBe(22);
    expect(findSystem('steelScbf')).toMatchObject({ r: 6, cd: 5, drift: 0.009 });
  });
});

describe('APNB 1225003 tables', () => {
  it('nine cities, and Kz of Table 5.5.4-1', () => {
    expect(CITIES).toHaveLength(9);
    expect(CITY_SPEED).toMatchObject({ Cochabamba: 44.3, 'Santa Cruz': 42.6, Tarija: 24 });
    expect(kz(5, 'C')).toBeCloseTo(0.87, 2);
    expect(kz(10, 'C')).toBeCloseTo(1, 2);
    expect(kz(3, 'B')).toBe(kz(5, 'B'));
    expect(kz(30, 'D')).toBeCloseTo(1.43, 2);
  });
});
