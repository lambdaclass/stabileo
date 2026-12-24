import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadPlanInput } from '../../../engine/loads/load-plan';
import { planInput } from '../../__tests__/family-plan-helpers';
import type { CombinationInputs } from '../../cirsoc101/combinations';
import { EngineMessageError } from '../../message';
import { isService, isStrength, tableOf } from '../is-combinations';
import { beamPercent, columnShare, findIsOccupancy, isOccupancies, isPartition, isRoofLive, reduceIs, roofLoad } from '../is-loads';

const present = (...s: string[]) => Object.fromEntries(s.map((x) => [x, true])) as CombinationInputs['present'];
const input = (table?: string) => ({ occupancyKey: 'is_offices', codeInputs: table ? { 'is456-basis': { table } } : {} }) as unknown as LoadPlanInput;
const strength = (table: string | undefined, ...s: string[]) => isStrength({ present: present(...s) } as CombinationInputs, input(table)).combinations.map((c) => c.label);
const service = (table: string | undefined, ...s: string[]) => isService({ present: present(...s) } as CombinationInputs, input(table)).map((c) => c.label);

describe('IS 875 (Part 2) Table 1 and Table 2', () => {
  it('the uniform and the concentrated load of each use, as Table 1 prints them', () => {
    expect(isOccupancies()).toHaveLength(44);
    expect(findIsOccupancy('is_resRooms')).toMatchObject({ uniformKNm2: 2, concentratedKN: 1.8 });
    expect(findIsOccupancy('is_hotelDining')).toMatchObject({ uniformKNm2: 4, concentratedKN: 2.7 });
    expect(findIsOccupancy('is_offices')).toMatchObject({ uniformKNm2: 2.5, concentratedKN: 2.7 });
    expect(findIsOccupancy('is_officesNoStorage')).toMatchObject({ uniformKNm2: 4, concentratedKN: 4.5 });
    expect(findIsOccupancy('is_plantRooms')).toMatchObject({ uniformKNm2: 5, concentratedKN: 6.7, noReduction: true });
    expect(findIsOccupancy('is_warehouse')).toMatchObject({ uniformKNm2: 7.5, concentratedKN: 7, noReduction: true });
    expect(findIsOccupancy('is_garageCars')).toMatchObject({ uniformKNm2: 2.5, concentratedKN: 9, noReduction: true });
    expect(findIsOccupancy('is_toilets')).toMatchObject({ uniformKNm2: 2, concentratedKN: null });
    expect(isOccupancies().filter((o) => o.category === 'roof').map((o) => o.uniformKNm2)).toEqual([1.5, 0.75]);
  });

  it('roofs reached only for maintenance: 0.75 up to 10°, 0.02 less a degree beyond, at least 0.4', () => {
    [0.75, 0.75, 0.55, 0.45, 0.4].forEach((q, i) => expect(roofLoad([0, 10, 20, 25, 40][i]!)).toBeCloseTo(q, 12));
    expect(isRoofLive({ weight: 'light', atM2: 10, slopePercent: 50 }).lr).toBeCloseTo(0.75 - 0.02 * ((Math.atan(0.5) * 180) / Math.PI - 10), 12);
    expect(isRoofLive({ weight: 'light', atM2: 10, slopePercent: 100 }).lr).toBe(0.4);
    expect(isRoofLive({ weight: 'light', atM2: 10, slopePercent: 5 }).lr).toBe(0.75);
  });

  it('3.1.2: light partitions of unknown place at least 1 kN/m², none unless asked for', () => {
    expect(isPartition(2.5, 0)).toMatchObject({ qKNm2: 0, message: { key: 'loads.is.partition.off' } });
    expect(isPartition(2.5, 0.5)).toMatchObject({ qKNm2: 1, message: { key: 'loads.is.partition.belowMinimum' } });
    expect(isPartition(2.5, 1.3)).toMatchObject({ qKNm2: 1.3, message: { key: 'loads.is.partition.applied' } });
  });
});

describe('IS 875 (Part 2) 3.2, the reduction', () => {
  const at = (key: string, elementKind: Parameters<typeof reduceIs>[0]['elementKind'], floorsSupported: number, tributaryAreaM2 = 20) => {
    const o = findIsOccupancy(key)!;
    return reduceIs({ loKNm2: o.uniformKNm2!, tributaryAreaM2, elementKind, floorsSupported, noReduction: o.noReduction === true });
  };

  it('3.2.1: 0, 10, 20, 30, 40 up to ten floors and 50 % beyond, never less than the floor above keeps', () => {
    [1, 0.9, 0.8, 0.7, 0.6, 0.6].forEach((share, i) => expect(columnShare([1, 2, 3, 4, 5, 10][i]!)).toBeCloseTo(share, 12));
    expect(columnShare(11)).toBeCloseTo(6 / 11, 12);
    expect(columnShare(12)).toBe(0.5);
    expect(columnShare(20)).toBe(0.5);
    expect(at('is_offices', 'interiorColumn', 4).lKNm2).toBeCloseTo(1.75, 12);
  });

  it('3.2.1.1: floors of 5 kN/m² or more are not reduced below 5, and plant, storage and garages not at all', () => {
    const heavy = at('is_wholesale', 'interiorColumn', 6);
    expect(heavy.lKNm2).toBe(5);
    expect(heavy.reason.key).toBe('loads.is.reduction.heavyFloor');
    expect(heavy.refs.map((r) => r.clause)).toContain('3.2.1.1');
    expect(at('is_wholesale', 'interiorColumn', 1).refs.map((r) => r.clause)).not.toContain('3.2.1.1');
    expect(at('is_warehouse', 'interiorColumn', 8)).toMatchObject({ lKNm2: 7.5, reason: { key: 'loads.is.reduction.notPermitted' } });
    expect(at('is_garageCars', 'interiorBeam', 1, 200).lKNm2).toBe(2.5);
  });

  it('3.2.2: beams carrying 50 m² or more, 5 % for each 50 m², at most 25 %; none for roofs', () => {
    expect([49.9, 50, 120, 250, 400].map(beamPercent)).toEqual([0, 5, 10, 25, 25]);
    expect([-50, Number.NaN].map(beamPercent)).toEqual([0, 0]);
    expect(at('is_offices', 'interiorBeam', 1, 120).lKNm2).toBeCloseTo(2.25, 12);
    expect(at('is_offices', 'edgeBeamNoCantilever', 1, 40)).toMatchObject({ lKNm2: 2.5, reason: { key: 'loads.is.reduction.beamBelow' } });
    expect(at('is_roofAccess', 'interiorBeam', 1, 200).lKNm2).toBe(1.5);
    expect(at('is_offices', 'other', 5).lKNm2).toBe(2.5);
  });
});

describe('IS 456 Table 18 and IS 800 Table 4, the combinations', () => {
  it('IS 456: 1.5 D + 1.5 IL, 1.5 D + 1.5 WL or EL, 0.9 D where the dead load helps, and 1.2 on all together', () => {
    expect(strength(undefined, 'L', 'Lr', 'W', 'E')).toEqual([
      '1.5 D + 1.5 L + 1.5 Lr',
      '1.5 D + 1.5 W', '0.9 D + 1.5 W', '1.2 D + 1.2 L + 1.2 Lr + 1.2 W',
      '1.5 D + 1.5 E', '0.9 D + 1.5 E', '1.2 D + 1.2 L + 1.2 Lr + 1.2 E',
    ]);
    expect(strength(undefined)).toEqual(['1.5 D']);
  });

  it('IS 800: the leading imposed load at 1.5 and the accompanying at 1.05; with wind, 1.2 with 1.05 and 0.6, or with 0.53 and 1.2', () => {
    expect(strength('is800', 'L', 'W')).toEqual(['1.5 D + 1.5 L', '1.5 D + 1.5 W', '0.9 D + 1.5 W', '1.2 D + 1.2 L + 0.6 W', '1.2 D + 1.2 L + 1.2 W']);
    expect(strength('is800', 'L', 'Lr', 'W')).toEqual([
      '1.5 D + 1.5 L + 1.05 Lr', '1.5 D + 1.05 L + 1.5 Lr',
      '1.5 D + 1.5 W', '0.9 D + 1.5 W',
      '1.2 D + 1.2 L + 1.05 Lr + 0.6 W', '1.2 D + 1.2 L + 0.53 Lr + 1.2 W', '1.2 D + 1.05 L + 1.2 Lr + 0.6 W', '1.2 D + 0.53 L + 1.2 Lr + 1.2 W',
    ]);
  });

  it('serviceability: 1.0 each, 0.8 on the imposed load and the wind or earthquake together, in both tables', () => {
    for (const table of [undefined, 'is800']) {
      expect(service(table, 'L', 'W')).toEqual(['1.0 D + 1.0 L', '1.0 D + 1.0 W', '1.0 D + 0.8 L + 0.8 W']);
    }
  });

  it('where an imposed load may not act, each set of them combines on its own', () => {
    const labels = isStrength({ present: present('L', 'Lr'), notActing: true } as CombinationInputs, input()).combinations.map((c) => c.label);
    expect(labels).toEqual(['1.5 D + 1.5 L', '1.5 D + 1.5 Lr', '1.5 D + 1.5 L + 1.5 Lr']);
  });

  it('refuses a table it does not have, and the actions neither table combines', () => {
    expect(() => tableOf(input('is1893'))).toThrow(EngineMessageError);
    expect(() => strength(undefined, 'L', 'S')).toThrow(EngineMessageError);
    expect(() => strength(undefined, 'L', 'T')).toThrow(expect.objectContaining({ key: 'loads.is.combo.notCombined' }));
  });
});

describe('a plan of the IS family', () => {
  it('generates the floor and roof loads and the IS 456 combinations, citing only IS', () => {
    const p = buildLoadPlan(planInput('india', { roof: { use: 'maintenance', dead: 1, slopeDeg: 0 } }));
    expect(p.blockedKeys).toEqual([]);
    expect(p.combinations.filter((c) => c.purpose !== 'service').map((c) => c.label)).toEqual(['1.5 D + 1.5 L + 1.5 Lr']);
    expect(p.refs.map((r) => String(r.regulation)).filter((r) => !r.startsWith('is-'))).toEqual([]);
    expect(p.factors.occupancy.value).toBe(2.5);
  });

  it('the IS 800 table chosen in the combinations pane', () => {
    const p = buildLoadPlan(planInput('india', { codeInputs: { 'is456-basis': { table: 'is800' } }, roof: { use: 'maintenance', dead: 1, slopeDeg: 0 } }));
    expect(p.combinations.filter((c) => c.purpose !== 'service').map((c) => c.label)).toEqual(['1.5 D + 1.5 L + 1.05 Lr', '1.5 D + 1.05 L + 1.5 Lr']);
  });
});
