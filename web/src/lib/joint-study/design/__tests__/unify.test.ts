import { describe, expect, it } from 'vitest';
import { buildJoint } from '../../build';
import { templateStudy } from '../../scratch';
import type { EndPlateConnection } from '../../connections';
import type { JointStudy } from '../../study';
import { chooseSizes, needsOf, unify } from '../unify';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };

describe('a project brought to a few sizes', () => {
  it('keeps the largest size and groups the rest where it costs least', () => {
    expect(chooseSizes([{ size: 16, weight: 10 }, { size: 20, weight: 1 }, { size: 24, weight: 2 }], 2, (d) => d * d)).toEqual([16, 24]);
    expect(chooseSizes([{ size: 16, weight: 1 }, { size: 20, weight: 10 }, { size: 24, weight: 2 }], 2, (d) => d * d)).toEqual([20, 24]);
    expect(chooseSizes([{ size: 12, weight: 1 }, { size: 30, weight: 1 }], 1, (d) => d)).toEqual([30]);
    expect(chooseSizes([{ size: 16, weight: 1 }, { size: 20, weight: 1 }], 3, (d) => d)).toEqual([16, 20]);
  });

  it('takes each joint up to the kept sizes, with no more rows of larger bolts than carry what the smaller did', () => {
    const study = (id: number, d: number, rows: number, plateT: number): JointStudy => {
      const s = templateStudy('beamColumn', id, `J${id}`, names, 'C1');
      return { ...s, connections: s.connections.map((c) => (c.kind === 'endPlate' ? { ...c, plateT, join: { by: 'bolts' as const, d, grade: 'A325' as const, rows: rows } } : c)) };
    };
    const studies = [study(1, 16, 4, 12), study(2, 20, 2, 16), study(3, 24, 2, 20)];
    const needs = needsOf(studies);
    const bolts = chooseSizes(needs.bolts, 2, (d) => d * d), plates = chooseSizes(needs.plates, 2, (t) => t);
    const out = unify(studies, bolts, plates, (s) => 'input' in buildJoint(s));
    const used = new Set(out.studies.map((s) => (s.connections.find((c) => c.kind === 'endPlate') as EndPlateConnection).join).map((j) => (j.by === 'bolts' ? j.d : 0)));
    expect(used.size).toBeLessThanOrEqual(2);
    for (const [k, s] of out.studies.entries()) {
      const before = studies[k]!.connections.find((c) => c.kind === 'endPlate') as EndPlateConnection;
      const after = s.connections.find((c) => c.kind === 'endPlate') as EndPlateConnection;
      if (before.join.by !== 'bolts' || after.join.by !== 'bolts') throw new Error('bolted');
      expect(after.join.d).toBeGreaterThanOrEqual(before.join.d);
      expect(after.join.rows * after.join.d ** 2).toBeGreaterThanOrEqual(before.join.rows * before.join.d ** 2 - 1e-9);
      expect(after.plateT).toBeGreaterThanOrEqual(before.plateT);
    }
    expect(out.changes.length + out.kept.length).toBeGreaterThan(0);
  });
});
