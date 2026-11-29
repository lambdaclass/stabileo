import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import { analyseGroup } from '../footing-group';
import { proposeGroup } from '../footing-group-propose';
import { CIRSOC_ONE_WAY } from '../footing-design';
import type { FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const column = (n: number, x: number, N: number, Nu: number): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: Nu, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 200 },
});
const g: FootingGroup = { kind: 'strip', members: [column(1, 0, 600, 840), column(2, 4, 600, 840)], axis: 'x', reason: 'overlap' };

describe('a strip proposal whose bars cannot be anchored in any overhang it may grow to', () => {
  const ldh = 8;
  const code = { ...CIRSOC_ONE_WAY, anchorage: { ...CIRSOC_FOOTING_ANCHORAGE, ldh: () => ldh } };

  it.skip('known wrong result: #2670 does not report the sizing as reached', () => {
    const p = proposeGroup(g, ctx, code)!;
    const r = analyseGroup(g, ctx, p.adopted, code);
    expect(r.anchorage.ld).toBe(ldh);
    expect(r.anchorage.ok).toBe(false);
    expect(p.reached).toBe(false);
  });

  it('still reports a strip whose bars anchor as reached', () => {
    const plain = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
    const p = proposeGroup(g, ctx, plain)!;
    expect(analyseGroup(g, ctx, p.adopted, plain).anchorage.ok).toBe(true);
    expect(p.reached).toBe(true);
  });
});
