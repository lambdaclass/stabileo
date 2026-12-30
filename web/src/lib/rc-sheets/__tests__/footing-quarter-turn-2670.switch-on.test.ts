import { describe, it, expect } from 'vitest';
import { footingDemands, type FootingDemandInput, type FootingRecord } from '../footing-demands';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { footingsOnPlan, pressureCells } from '../level-map';
import type { FootingContext } from '../footing-types';

const fmt = makeFmt('.');
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.055, sizing: 'full', diameters: [10, 12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const reaction = (nodeId: number, fz: number) => ({ nodeId, fx: 0, fy: 0, fz, mx: 0, my: 0, mz: 0 });

function input(footings: FootingRecord[], nodes: Array<[number, { x: number; y: number; z: number }]> = [[1, { x: 0, y: 0, z: 0 }]]): FootingDemandInput {
  const ids = nodes.map(([n]) => n);
  return {
    supportNodes: ids, nodes: new Map(nodes), footings,
    columnAt: (n) => ({ b: 0.4, h: 0.4, name: `C${n}` }),
    soilOf: () => ({ name: 'S', allowable: 200 }),
    sets: [{ name: '1.2D+1.6L', result: { reactions: ids.map((n) => reaction(n, 900)) } }],
    cases: [{ type: 'D', result: { reactions: ids.map((n) => reaction(n, 400)) } }, { type: 'L', result: { reactions: ids.map((n) => reaction(n, 200)) } }],
  };
}

const isolated = (rotationDeg: number, over: Partial<FootingRecord> = {}): FootingRecord => ({ id: 7, name: 'Z7', nodeId: 1, kind: 'isolated', B: 2, L: 2.4, thickness: 0.5, rotationDeg, eccentricityB: 0.2, eccentricityL: 0, cover: 0.05, foundingElevation: -1.5, soilProfileId: 3, ...over });

describe('a modelled footing turned a quarter', () => {
  it('an isolated footing turned 90° reads in global axes instead of being refused', () => {
    const [d] = footingDemands(input([isolated(90, { anchor: [1, 0] })]));
    expect(d!.footing!.outOfScope).toBeUndefined();
    expect(d!.footing).toMatchObject({ B: 2.4, L: 2, anchor: [0, 1] });
    expect(d!.footing!.ex).toBeCloseTo(0, 9);
    expect(d!.footing!.ey).toBeCloseTo(0.2, 9);
  });

  it('an isolated footing turned 270° turns its offset and its property-line anchor the other way', () => {
    const [d] = footingDemands(input([isolated(270, { anchor: [1, 0] })]));
    expect(d!.footing!.outOfScope).toBeUndefined();
    expect(d!.footing).toMatchObject({ B: 2.4, L: 2, anchor: [0, -1] });
    expect(d!.footing!.ey).toBeCloseTo(-0.2, 9);
  });

  it('a combined footing turned 90° turns its property-line anchor with its plan', () => {
    const comb: FootingRecord = { id: 8, name: 'Z8', nodeId: 1, kind: 'combined', B: 4, L: 1.5, thickness: 0.5, rotationDeg: 90, eccentricityB: 1.2, eccentricityL: 0, cover: 0.05, foundingElevation: -1.5, soilProfileId: 3, supportedNodeIds: [2], anchor: [0, 1] };
    const [d] = footingDemands(input([comb], [[1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 2.4, z: 0 }]]));
    expect(d!.footing!.outOfScope).toBeUndefined();
    expect(d!.footing!.anchor).toEqual([-1, 0]);
  });

  it('the row of an isolated footing turned 90° is the row of the same plan typed unturned', () => {
    const [turned] = footingDemands(input([isolated(90, { eccentricityB: 0 })]));
    const [plain] = footingDemands(input([isolated(0, { B: 2.4, L: 2, eccentricityB: 0 })]));
    const a = footingRow(turned!, ctx, undefined, fmt)!, b = footingRow(plain!, ctx, undefined, fmt)!;
    expect(a.verifications.map((v) => v.label)).not.toContain('rcSheets.v.footOut.rotated');
    expect([a.B, a.L, a.h, a.status, a.utilization]).toEqual([b.B, b.L, b.h, b.status, b.utilization]);
    expect(a.verifications.map((v) => [v.label, v.ok])).toEqual(b.verifications.map((v) => [v.label, v.ok]));
  });

  it.each([0, 90, 180, 270])('turned %i°, the pressure painted on the plan fills the drawn footing and carries its load where the column stands', (deg) => {
    const quarter = deg / 90, [d] = footingDemands(input([isolated(deg, { eccentricityB: 0.2, eccentricityL: -0.1 })], [[1, { x: 7, y: 3, z: 0 }]]));
    const { B, L, h, ex, ey } = d!.footing!, mesh = { dia: 12, spacing: 0.15 };
    const [on] = footingsOnPlan([footingRow(d!, ctx, { B, L, h, ex, ey, x: mesh, y: mesh }, fmt)!]), cells = pressureCells(on!, 40);
    const sides = [on!.box.x1 - on!.box.x0, on!.box.y1 - on!.box.y0];
    expect(sides[0]).toBeCloseTo(quarter % 2 ? 2.4 : 2, 9);
    expect(sides[1]).toBeCloseTo(quarter % 2 ? 2 : 2.4, 9);
    expect([Math.min(...cells.map((c) => c.box.x0)), Math.max(...cells.map((c) => c.box.x1)), Math.min(...cells.map((c) => c.box.y0)), Math.max(...cells.map((c) => c.box.y1))])
      .toEqual([on!.box.x0, on!.box.x1, on!.box.y0, on!.box.y1].map((v) => expect.closeTo(v, 9)));
    const area = (c: (typeof cells)[number]) => (c.box.x1 - c.box.x0) * (c.box.y1 - c.box.y0), N = cells.reduce((s, c) => s + c.v * area(c), 0);
    const at = (k: 'x' | 'y') => cells.reduce((s, c) => s + c.v * area(c) * ((c.box[`${k}0`] + c.box[`${k}1`]) / 2), 0) / N;
    const centre = { x: (on!.box.x0 + on!.box.x1) / 2, y: (on!.box.y0 + on!.box.y1) / 2 }, W = on!.row.bearing!.weight;
    expect(N).toBeCloseTo(600 + W, 4);
    expect(at('x')).toBeCloseTo((600 * 7 + W * centre.x) / (600 + W), 3);
    expect(at('y')).toBeCloseTo((600 * 3 + W * centre.y) / (600 + W), 3);
  });

  it('an oblique footing, refused, is not drawn on the plan', () => {
    expect(footingsOnPlan([footingRow(footingDemands(input([isolated(30)]))[0]!, ctx, undefined, fmt)!])).toEqual([]);
  });

  it('an oblique footing is still refused, on either side of a quarter', () => {
    for (const deg of [45, 89.9, 90.1, 180.5]) expect(footingDemands(input([isolated(deg)]))[0]!.footing!.outOfScope).toBe('rotated');
  });

  it('a footing turned a half or not at all reads as typed', () => {
    for (const deg of [0, 180, -180]) {
      const f = footingDemands(input([isolated(deg)]))[0]!.footing!;
      expect(f.outOfScope).toBeUndefined();
      expect([f.B, f.L]).toEqual([2, 2.4]);
      expect(f.ex).toBeCloseTo(deg === 0 ? 0.2 : -0.2, 9);
    }
  });
});
