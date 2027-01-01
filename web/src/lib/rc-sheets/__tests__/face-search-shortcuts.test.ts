import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { faceBars, faceLayout, rowsInTwo, setBeamAggregate } from '../bars';
import type { BeamContext } from '../beam-row';
import type { BeamAdopted } from '../types';
import { DEFAULT_AGGREGATE_MM } from '../types';
import { is456Mat } from '../is456/basis';
import * as is456 from '../is456/beam-flexure';
import { nbrMat } from '../nbr6118/basis';
import * as nbr6118 from '../nbr6118/beam-flexure';
import { ts500Mat } from '../ts500/basis';
import * as ts500 from '../ts500/beam-flexure';
import { sectionDemand } from '../../../components/tools/studio/rc/forces';

afterEach(() => setBeamAggregate(DEFAULT_AGGREGATE_MM));
const group = (least: number) => fc.record({ count: fc.integer({ min: least, max: 16 }), dia: fc.constantFrom(8, 10, 12.5, 16, 20, 25, 32) });
const width = fc.integer({ min: 10, max: 100 }).map((k) => k / 100);

describe('the shortcuts of the search for bars', () => {
  it('a face is refused without laying it out only when its layout would be', () => {
    let refused = 0;
    fc.assert(fc.property(fc.array(group(0), { minLength: 1, maxLength: 3 }), width, fc.constantFrom(0.02, 0.03, 0.05), fc.constantFrom(6, 8, 12), fc.constantFrom(10, 19, 40), (groups, b, cover, tie, aggregate) => {
      setBeamAggregate(aggregate);
      const bars = faceBars(groups, b, cover, tie), rows = [...new Set(bars.map((x) => x.row))].map((r) => bars.filter((x) => x.row === r).length);
      const quick = rowsInTwo(groups, b, cover, tie);
      expect(quick.fits).toBe(rows.length <= 2 && faceLayout(groups, b, cover, tie).fits);
      if (quick.fits) expect(quick.rows).toEqual(rows);
      if (!quick.fits && !quick.rows.length) refused++;
    }), { numRuns: 3000, seed: 5 });
    expect(refused).toBeGreaterThan(200);
  });

  it('a pair of faces holds when all its bending checks do', () => {
    const c: BeamContext = { mat: { fc: 25, fy: 500 }, cover: 0.03, stirrupDia: 8, torsion: 'equilibrium', diameters: [10, 12, 16, 20, 25] };
    const seen = { yes: 0, no: 0 };
    fc.assert(fc.property(fc.array(group(2), { minLength: 1, maxLength: 2 }), fc.array(group(2), { minLength: 1, maxLength: 2 }), fc.integer({ min: 20, max: 70 }).map((k) => k / 100), fc.integer({ min: -300, max: 300 }), (bottom, top, h, m) => {
      const a: BeamAdopted = { bottom, top, stirrups: { legs: 2, dia: 8, spacing: 0.15 } }, d = sectionDemand(0.3, h, m, 50);
      const answers = [
        [ts500.flexHolds(c, ts500Mat(c.mat), d, a), ts500.flexChecks(c, ts500Mat(c.mat), d, a)],
        [is456.flexHolds(c, is456Mat(c.mat), d, a, 0), is456.flexChecks(c, is456Mat(c.mat), d, a, 0)],
        [is456.flexHolds(c, is456Mat(c.mat), d, a, 15), is456.flexChecks(c, is456Mat(c.mat), d, a, 15)],
        [nbr6118.flexHolds(c, nbrMat(c.mat), d, a), nbr6118.flexChecks(c, nbrMat(c.mat), d, a)],
      ] as const;
      for (const [holds, checks] of answers) { expect(holds).toBe(checks.every((x) => x.ok)); seen[holds ? 'yes' : 'no']++; }
    }), { numRuns: 400, seed: 5 });
    expect(Math.min(seen.yes, seen.no)).toBeGreaterThan(100);
  });
});
