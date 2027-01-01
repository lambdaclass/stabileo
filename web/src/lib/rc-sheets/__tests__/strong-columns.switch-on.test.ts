/** The strong-column rule is of the sum at a joint (§18.7.3.2): a column that cannot take its share is asked only for what the others leave. */
import { describe, it, expect } from 'vitest';
import { defaultSeismicDesign } from '../../model/seismic-design';
import { beamRow, type BeamDemand, type BeamRow, type SectionEnv } from '../beam-row';
import { columnRow, type ColumnDemand, type ColumnRow } from '../column-row';
import { stackOver } from '../column-stack';
import { makeFmt } from '../format';
import { frameJoints, type JointContext } from '../joints';
import { strongColumns } from '../strong-columns';
import type { BeamAdopted } from '../types';

const f = makeFmt('.');
const mat = { fc: 25, fy: 420 };
const ctx = { mat, cover: 0.03, tieDia: 10, diameters: [12, 16, 20, 25], seismic: { overstrength: 1.25 } };
const storey = (k: number, pu: number, lu: number): ColumnDemand => ({
  key: `column:1:${k}`, name: 'C1', level: `N${k}`, b: 0.4, h: 0.4, length: 3, lu, psiTop: 1, psiBot: 1, nodes: { bottom: k + 1, top: k + 2 },
  cases: [{ combo: 'U', pu, puMin: pu * 0.95, mxTop: 15, mxBot: -15, myTop: 4, myBot: -4, vx: 10, vy: 5 }], joints: { bottom: 0.5, top: 0.5 },
});

const sec = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos }, neg: { value: neg }, nPos: 0, nNeg: 0 });
const beam = (k: number, startNode: number, endNode: number, top: BeamAdopted['top']): BeamRow => {
  const d: BeamDemand = {
    key: `beam:7:${k}`, name: `V1-${k + 1}`, level: 'N1', length: 6, b: 0.3, h: 0.65, start: sec(0, 0, 90), span: sec(3, 60, 0), end: sec(6, 0, 90),
    negAny: { value: 90 }, nNegAny: 0, vu: { value: 80 }, nAtV: 0, tu: { value: 0 }, combos: [],
    line: { group: 7, index: k, spans: 2, startNode, endNode, lineName: 'V1' },
  };
  return beamRow(d, { mat, cover: 0.03, stirrupDia: 10, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' } as never,
    { bottom: [{ count: 2, dia: 20 }], top, stirrups: { dia: 10, legs: 2, spacing: 0.1 } }, f);
};

const nodes = new Map([[1, 0, 0], [2, 0, 3], [3, 0, 6], [4, -6, 3], [5, 6, 3]].map(([id, x, z]) => [id!, { id: id!, x: x!, y: 0, z: z! }]));
const joint: JointContext = { fc: () => mat.fc, beamFc: () => mat.fc, fy: mat.fy, cover: () => 0.03, beamCover: () => 0.03, settings: defaultSeismicDesign() };

function sized(top: BeamAdopted['top']) {
  const beams = [beam(0, 4, 2, top), beam(1, 2, 5, top)], asked: Array<{ low: number; high: number }> = [];
  const design = (minMn: ReadonlyMap<string, number>): ColumnRow[] => {
    const low = storey(0, 600, 2.6), high = storey(1, 100, 2.2);
    asked.push({ low: minMn.get(low.key) ?? 0, high: minMn.get(high.key) ?? 0 });
    const below = columnRow(low, { ...ctx, minMn: minMn.get(low.key) } as never, undefined, f, {});
    return [below, columnRow(high, { ...ctx, minMn: minMn.get(high.key) } as never, undefined, f, stackOver(below, high))];
  };
  const rows = strongColumns(design(new Map()), beams, nodes, joint, design);
  const at = frameJoints(rows, beams, nodes, joint).joints.find((j) => j.nodeId === 2)!;
  if (at.missingColumns) throw new Error('the joint lacks its columns');
  return { rows, asked, sum: at.strongColumn };
}

describe('the share of a joint two columns take', () => {
  it('is what the one below leaves where the one above cannot hold the shear of its equal share', () => {
    const { rows, asked, sum } = sized([{ count: 4, dia: 25 }]);
    expect(asked).toHaveLength(3);
    expect(asked[2]!.low).toBe(asked[1]!.low);
    expect(asked[2]!.high).toBeLessThan(0.9 * asked[1]!.high);
    expect(rows.map((r) => r.status)).toEqual(['ok', 'ok']);
    expect(sum.sumColumns).toBeGreaterThanOrEqual(sum.required);
    expect(sum.ok).toBe(true);
  });

  it('stays equal, and the column fails, where the one below leaves too much', () => {
    const { rows, asked, sum } = sized([{ count: 6, dia: 20 }]);
    expect(asked[asked.length - 1]).toEqual(asked[1]);
    expect(rows.map((r) => r.status)).toEqual(['ok', 'fail']);
    expect(rows[1]!.verifications.filter((v) => !v.ok).map((v) => v.label)).toContain('rcSheets.v.seisColVe');
    expect(sum.ok).toBe(true);
  });
});
