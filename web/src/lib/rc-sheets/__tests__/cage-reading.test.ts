import fc from 'fast-check';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as bars from '../bars';
import { relievedByCombo, type BeamDemand } from '../beam-row';
import { faceReader, keptByPosition } from '../cage-reading';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { BarGroup, BeamAdopted } from '../types';

vi.mock('../bars', async (original) => {
  const real = await original<typeof bars>();
  return { ...real, faceLayout: vi.fn(real.faceLayout) };
});
const laid = vi.mocked(bars.faceLayout);
beforeEach(() => { laid.mockClear(); });

const group = fc.record({ count: fc.integer({ min: 0, max: 9 }), dia: fc.constantFrom(10, 12, 16, 20, 25, 32) });

describe('a face read once', () => {
  it('reads what laying out the bars gives, however often and in whatever order it is asked', () => {
    fc.assert(fc.property(fc.array(fc.tuple(fc.array(group, { maxLength: 3 }), fc.constantFrom(6, 8, 10, 12)), { minLength: 1, maxLength: 12 }), fc.double({ min: 0.2, max: 0.8, noNaN: true }), (asked, b) => {
      const read = faceReader(b, 0.03);
      for (const [groups, tie] of [...asked, ...asked]) {
        expect(read(groups, tie)).toEqual({ centroid: bars.faceLayout(groups, b, 0.03, tie).centroidFromFace, area: bars.groupsArea(groups) });
      }
    }), { numRuns: 100 });
  });

  it('follows the bars when the array that carries them changes', () => {
    const read = faceReader(0.25, 0.03), groups: BarGroup[] = [{ count: 2, dia: 16 }], before = read(groups, 8);
    groups[0]!.count = 6;
    groups.push({ count: 4, dia: 25 });
    expect(read(groups, 8)).toEqual(faceReader(0.25, 0.03)(groups, 8));
    expect(read(groups, 8).area).toBeGreaterThan(3 * before.area);
  });

  it('looks each position up once, where there is nothing to find too', () => {
    const find = vi.fn((x: number) => (x > 1 ? x : undefined)), at = keptByPosition(find);
    expect([2, 0.5, 2, 0.5, 2].map(at)).toEqual([2, undefined, 2, undefined, 2]);
    expect(find).toHaveBeenCalledTimes(2);
  });
});

describe('a pulled beam, station by station', () => {
  const c = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, tieDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
  const cage: BeamAdopted = { bottom: [{ count: 4, dia: 20 }], top: [{ count: 3, dia: 16 }], stirrups: { dia: 8, legs: 2, spacing: 0.1 } };
  const xs = [0, 1, 2, 3, 4, 5, 6], n = -80;

  function demand(combos: number): BeamDemand {
    const at = (x: number) => ({ x, pos: { value: 24 }, neg: { value: 0 }, nPos: n, nNeg: 0 });
    return {
      key: 'beam:1:0', name: 'V1', length: 6, b: 0.25, h: 0.55, start: at(0), span: at(3), end: at(6), negAny: { value: 0 }, nNegAny: 0,
      vu: { value: 30 }, nAtV: n, tu: { value: 0 }, env: xs.map((x) => ({ x, pos: 24, neg: 0, v: 30, t: 0, nPos: n, nNeg: 0 })),
      combos: Array.from({ length: combos }, (_, i) => {
        const m = 20 + i % 5;
        return { combo: `U${i}`, mStart: m, mSpan: m, mEnd: m, mPos: m, mNeg: 0, nStart: n, nSpan: n, nEnd: n, v: 30, nV: n, t: 0, stations: xs.map((x) => ({ x, m, v: 30, n, t: 0, shear: true })), unbent: [{ x: 2.5, n }] };
      }),
    } as never as BeamDemand;
  }
  const layouts = (run: () => unknown) => { laid.mockClear(); run(); return laid.mock.calls.length; };

  it.each(['cirsoc201-2025', 'aci318-19'] as const)('lays its bars out no more times with forty combinations than with ten under %s', (code) => {
    const row = (combos: number) => () => expect(rulesFor(code).beamRow(demand(combos), c as never, cage as never, makeFmt('.')).combos.rows).toHaveLength(combos);
    expect(layouts(row(40))).toBe(layouts(row(10)));
  });

  it('lays each face out once for the face bending relieves, whatever the number of combinations', () => {
    const d = demand(40), relieved = relievedByCombo(d, c as never, cage, 378);
    expect(layouts(() => d.combos.forEach(relieved))).toBe(2);
  });

  it('reads at each position the bars that are there', () => {
    const d = demand(1), few = [{ count: 2, dia: 10 }], stations = [{ x: 2, bottom: cage.bottom, top: few }];
    const at = (x: number, a: BeamAdopted) => relievedByCombo({ ...d }, c as never, a, 378)({ ...d.combos[0]!, stations: [{ x, m: 0, v: 0, n, t: 0, shear: false }], unbent: [] }).top;
    expect(at(2, { ...cage, stations })).toBeCloseTo(at(2, { ...cage, top: few }), 12);
    expect(at(1, { ...cage, stations })).toBe(at(1, cage));
    expect(at(2, { ...cage, stations })).toBeGreaterThan(2 * at(1, { ...cage, stations }));
  });
});
