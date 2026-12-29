import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { criteriaOf } from '../criteria';
import { capMeshes } from '../pile-cap';
import { CIRSOC_ONE_WAY } from '../footing-design';
import type { CapPiles, FootingAdopted, FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };

function demand(N: number, My: number): FootingDemand {
  return {
    key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
    service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
    combos: [{ combo: '1.2D+1.6L', N: 1.4 * N, Mx: 0, My, Vx: 0, Vy: 0 }],
    soil: { name: 'S', allowable: 150 }, piles: spec,
  };
}

const tieByHand = (r: ReturnType<typeof footingRow>) =>
  Math.max(...r.cap!.piles.map((p) => p.factored * Math.abs(p.x + r.ex))) / r.cap!.stm!.z;

describe('a deep two-pile cap\'s tie from its heavier side', () => {
  for (const My of [120, -120]) {
    it(`My = ${My}: the tie is the heavier pile's R·a/z, whichever side it is on`, () => {
      const r = footingRow(demand(700, My), ctx, undefined, fmt);
      expect(r.cap!.piles).toHaveLength(2);
      expect(r.cap!.deep).toBe(true);
      const R = r.cap!.piles.map((p) => p.factored);
      expect(Math.abs(R[0]! - R[1]!)).toBeGreaterThan(1);
      expect(r.cap!.stm!.tx).toBeCloseTo(tieByHand(r), 3);
    });
  }

  it('with no moment both sides give the same tie', () => {
    const r = footingRow(demand(700, 0), ctx, undefined, fmt);
    expect(r.cap!.stm!.tx).toBeCloseTo(tieByHand(r), 3);
  });
});

describe('a cap at a property line, its column past its piles, proposed for the tie it reports', () => {
  const ground = [{ name: 'clay', thickness: 30, shaftFrictionKPa: 60, tipResistanceKPa: 2000 }];
  const counted = { ...ctx, criteria: criteriaOf({ footingPileTensionShare: 70 }) };
  const atLine = (side: 1 | -1): FootingDemand => ({
    ...demand(1500, 0), combos: [{ combo: '1.2D+1.6L', N: 2100, Mx: 0, My: 0, Vx: 0, Vy: 0 }],
    piles: { ...spec, capacity: 0, source: 'layers', strata: ground }, edge: { anchor: [side, 0], source: 'lines', balance: 'eccentric', partners: [] },
  });
  for (const side of [1, -1] as const) {
    it(`anchor [${side}, 0]: every tie and minimum the cap reports is met by the mesh it was given`, () => {
      const deep = footingRow(atLine(-1), counted, undefined, fmt).adopted as FootingAdopted & { piles: CapPiles };
      const mirrored = { ...deep, ex: -side * deep.ex, piles: { ...deep.piles, at: deep.piles.at.map(([x, y]) => [-side * x, y] as [number, number]) } };
      const meshed = { ...mirrored, ...capMeshes(atLine(side), counted, mirrored, CIRSOC_ONE_WAY) };
      const r = footingRow(atLine(side), counted, meshed, fmt);
      const t = r.cap!.stm!;
      expect(t).not.toBeNull();
      expect(t.tie.x).toBeGreaterThanOrEqual(t.asx - 1e-6);
      expect(t.tie.y).toBeGreaterThanOrEqual(t.asy - 1e-6);
      expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([...(r.cap!.tension.factored > 0 ? ['rcSheets.u.pileBarAnchor'] : []), ...(r.cap!.tension.factored > 0 ? ['rcSheets.u.capPileUplift'] : []), 'rcSheets.u.capTie']);
    });
  }
});
