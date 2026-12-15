import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import { analyseGroup, groupBearing } from '../footing-group';
import { CIRSOC_ONE_WAY, leverOf } from '../footing-design';
import { baseWeight } from '../footing-mechanics';
import type { FootingAdopted, FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const column = (n: number, x: number, N: number): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4, storey: 3 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 1.4 * N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 300 },
  edge: { anchor: [0, -1], source: 'lines', balance: 'strap', partners: [{ axis: 'y', key: `footing:p${n}`, nodeId: 10 + n, name: `P${n}`, L: 5, column: { b: 0.4, h: 0.4 }, permanent: 5000 }] },
});
const g: FootingGroup = { kind: 'strip', members: [column(1, 0, 600), column(2, 4, 1200)], axis: 'x', reason: 'overlap' };
const mesh = { dia: 16, spacing: 0.1 };
const a = { B: 5, L: 1.2, h: 0.6, ex: 2, ey: 0.4, x: mesh, y: mesh, tops: { x: mesh }, columns: {} } as FootingAdopted;
const pull = (N: number) => (N * 0.4) / (5 - 0.4);

describe('a strip strapped across at columns with unequal pulls', () => {
  it('the service pressure takes each pull at its column', () => {
    const b = groupBearing(g, a)!, N = 600 + 1200 + pull(600) + pull(1200);
    const weight = baseWeight(a.B, a.L, a.h, leverOf(g.members[0]!, a.h), 18);
    expect(b.weight).toBeCloseTo(weight, 9);
    expect(b.ex * (N + weight)).toBeCloseTo(-2 * (600 + pull(600)) + 2 * (1200 + pull(1200)), 6);
  });

  it('each combination\'s pressure takes each pull at its column', () => {
    const r = analyseGroup(g, ctx, a, code);
    expect(r.straps.map((s) => s.byCombo?.U)).toEqual([expect.closeTo(pull(840), 9), expect.closeTo(pull(1680), 9)]);
    expect(r.combos[0]!.N).toBeCloseTo(840 + 1680 + pull(840) + pull(1680), 6);
    expect(r.combos[0]!.my).toBeCloseTo(-2 * (840 + pull(840)) + 2 * (1680 + pull(1680)), 6);
  });

  it('a strip on springs carries each pull at its column', () => {
    const soft = (d: FootingDemand): FootingDemand => ({ ...d, soil: { ...d.soil!, subgrade: 200000 } });
    const plain = (d: FootingDemand): FootingDemand => {
      const { edge: _, ...rest } = soft(d);
      return { ...rest, service: { ...d.service!, N: d.service!.N + pull(d.service!.N) }, combos: d.combos.map((k) => ({ ...k, N: k.N + pull(k.N) })) };
    };
    const strapped = analyseGroup({ ...g, members: g.members.map(soft) }, ctx, a, code).strips[0]!;
    const loaded = analyseGroup({ ...g, members: g.members.map(plain) }, ctx, a, code).strips[0]!;
    expect(strapped.rigid).toBe(false);
    expect(loaded.winkler).toBeDefined();
    expect(strapped.winkler!.y).toBeCloseTo(loaded.winkler!.y, 12);
    expect(strapped.winkler!.mBottom).toBeCloseTo(loaded.winkler!.mBottom, 9);
    expect(strapped.winkler!.mTop).toBeCloseTo(loaded.winkler!.mTop, 9);
  });
});
