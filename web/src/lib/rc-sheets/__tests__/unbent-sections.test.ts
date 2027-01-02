/**
 * A beam in tension whose bending changes sign: at that point neither face is relieved and each
 * holds half the force. Fixed-ended span of 6 m with 30 kN/m and 200 kN of tension, 25×55 cm, cover
 * 3 cm, Ø8 stirrups: its moment is w·(L·x/2 − x²/2 − L²/12), zero at L/2 ∓ L/(2·√3).
 */
import { describe, expect, it } from 'vitest';
import { beamDemands } from '../demands';
import { groupsArea } from '../bars';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { unbentPoints } from '../pulled-through';
import { SHEET_CODE_LIST, type BarGroup, type BeamAdopted, type SheetCode } from '../types';

const L = 6, w = 30, zeros = [L / 2 - L / (2 * Math.sqrt(3)), L / 2 + L / (2 * Math.sqrt(3))];
const moment = (x: number) => w * (L * x / 2 - x * x / 2 - L * L / 12);

function fixedSpan(tension: number, reversed = false) {
  const end = w * L * L / 12, shear = w * L / 2;
  const forces = {
    elementId: 1, length: L, nStart: tension, nEnd: tension, myStart: -end, myEnd: -end, mzStart: 0, mzEnd: 0, mxStart: 0, mxEnd: 0, vyStart: 0, vyEnd: 0, vzStart: shear, vzEnd: -shear,
    hingeStart: false, hingeEnd: false, qYI: 0, qYJ: 0, qZI: -w, qZJ: -w, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
  };
  const nodes = new Map([[1, { id: 1, x: reversed ? L : 0, y: 0, z: 3 }], [2, { id: 2, x: reversed ? 0 : L, y: 0, z: 3 }]]);
  return beamDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]), supportNodes: new Set([1, 2]), shells: { nodes },
    sections: new Map([[1, { id: 1, shape: 'rect', b: 0.25, h: 0.55 }]]),
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1], quads: [], plates: [] }], sets: [{ name: 'U', result: { elementForces: [forces] } }],
  } as unknown as Parameters<typeof beamDemands>[0])[0]!;
}

describe('where the bending of a span in tension changes sign', () => {
  it.each([[false], [true]])('is found between the stations (element reversed: %s)', (reversed) => {
    const combo = fixedSpan(200, reversed).combos[0]!;
    expect(combo.mPos).toBeCloseTo(w * L * L / 24, 6);
    expect(combo.stations!.every((s) => Math.abs(s.m - moment(s.x)) < 1e-6)).toBe(true);
    expect(combo.stations!.some((s) => zeros.some((z) => Math.abs(z - s.x) < 0.1))).toBe(false);
    expect(combo.unbent).toHaveLength(2);
    combo.unbent!.forEach((u, i) => { expect(Math.abs(u.x - zeros[i]!)).toBeLessThan(1e-3); expect(u.n).toBeCloseTo(-200, 9); });
  });

  it('asks nothing in compression or without axial force', () => {
    for (const n of [0, -200]) expect(fixedSpan(n).combos[0]!.unbent).toBeUndefined();
  });

  it('reads the axial force at the point itself, and no point where a couple turns the moment at once', () => {
    const at = (x: number) => ({ m: 10 * (x - 1), n: -100 * x });
    expect(unbentPoints([{ x: 0, ...at(0) }, { x: 3, ...at(3) }], at)).toEqual([{ x: expect.closeTo(1, 6), n: expect.closeTo(-100, 4) }]);
    const couple = (x: number) => ({ m: x < 1 ? -10 : 10, n: -100 });
    expect(unbentPoints([{ x: 0, m: -10, n: -100 }, { x: 1, m: -10, n: -100 }, { x: 1, m: 10, n: -100 }, { x: 3, m: 10, n: -100 }], couple)).toEqual([]);
  });
});

describe.each(SHEET_CODE_LIST)('bars cut beside that point under %s', (code: SheetCode) => {
  const thick: BarGroup[] = [{ count: 4, dia: 16 }], thin: BarGroup[] = [{ count: 2, dia: 10 }];
  const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, tieDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
  const partial = ['en1992-1-1', 'bs-en1992-1-1', 'ts500-2000', 'is456-2000', 'nbr6118-2023', 'ce2021-concrete', 'ntc2018-concrete'].includes(code);
  const demand = fixedSpan(200), x = demand.combos[0]!.unbent![0]!.x;
  const everyCombo = (top: BarGroup[]) => {
    const stations = [...new Set([...demand.combos[0]!.stations!, ...demand.combos[0]!.unbent!].map((s) => s.x))].map((at) => ({ x: at, bottom: thick, top: at === x ? top : thick }));
    const cage: BeamAdopted = { bottom: thick, top: thick, stirrups: { dia: 8, legs: 2, spacing: 0.1 }, stations };
    return rulesFor(code).beamRow(demand, ctx as never, cage as never, makeFmt('.')).verifications.find((v) => v.label === 'rcSheets.v.everyCombo')!;
  };

  it('fail where they hold less than half the force, 200·0,229 / 0,461 = 99,3 kN', () => {
    expect(everyCombo(thick).ok).toBe(true);
    const short = everyCombo(thin);
    expect(short.ok).toBe(false);
    expect(short.ratio).toBeCloseTo(99.3 / (groupsArea(thin) * (partial ? 420 / 1.15 : 0.9 * 420) / 10), 1);
  });
});
