/**
 * Operations laid on joints of the catalogue and analysed by the engine: continuity stiffeners in
 * a column opposite a welded beam's flanges, welded to the column and relieving it; a doubler on
 * the column's web, lapped and welded round; an opening in an end plate; and what is refused.
 */
import { describe, expect, it } from 'vitest';
import { buildJoint } from '../build';
import { templateStudy, type JointTemplate } from '../scratch';
import { analyzeJointFe } from '../../connection/fe/kernel';
import { defaultOperation, readOperation, type Operation } from '../operations';
import type { JointStudy } from '../study';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };
const study = (template: JointTemplate, operations: Operation[] = []): JointStudy => ({ ...templateStudy(template, 1, 'J', names, 'C1'), quality: 'fast', findLimit: false, operations });
const flange = (300 - 10.7) / 2;
const continuity: Operation[] = [
  { kind: 'stiffener', id: 1, member: 1, at: flange, thickness: 12, sides: 'both', chamfer: 15, weld: null },
  { kind: 'stiffener', id: 2, member: 2, at: flange, thickness: 12, sides: 'both', chamfer: 15, weld: null },
];

describe('stiffeners in a column opposite a welded beam’s flanges', () => {
  it('are laid either side of the web between the flanges, welded to the column, and relieve its flanges', () => {
    const plain = buildJoint(study('beamColumnWelded'));
    const stiff = buildJoint(study('beamColumnWelded', continuity));
    if (!('input' in plain) || !('input' in stiff)) throw new Error('blocked');
    const plates = stiff.input.plates!.filter((p) => p.id.startsWith('stiffener'));
    expect(plates.map((p) => p.id).sort()).toEqual(['stiffener1a', 'stiffener1b', 'stiffener2a', 'stiffener2b']);
    const p = plates[0]!;
    expect(p.thickness).toBeCloseTo(0.012, 12);
    expect(p.outline).toHaveLength(6);
    const height = Math.max(...p.outline.map((q) => q[1]));
    expect(height).toBeCloseTo(0.2 - 2 * 0.015, 6);
    const welded = stiff.geometry.welds.filter((w) => w.id.includes('stiffener'));
    expect(welded.length).toBeGreaterThanOrEqual(8);
    const [a, b] = [analyzeJointFe(plain.input).cases[0]!, analyzeJointFe(stiff.input).cases[0]!];
    const columnFlanges = (r: typeof a) => Math.max(...r.checks.filter((c) => c.kind === 'plateStrain' && /^m[12]\//.test(c.part)).map((c) => c.ratio), 0);
    expect(b.analysis.stop).toBe('completed');
    expect(b.utilization).toBeLessThanOrEqual(a.utilization * 1.05);
    expect(columnFlanges(b)).toBeLessThanOrEqual(columnFlanges(a) + 1e-9);
    const turn = (r: typeof a) => Math.max(...r.analysis.ends.map((e) => Math.hypot(...e.rotation)));
    expect(turn(b)).toBeLessThan(turn(a));
  }, 300_000);
});

describe('a doubler and an opening', () => {
  it('lap a plate on the column’s web, welded round, and cut a hole in the end plate', () => {
    const doubler: Operation = { kind: 'doubler', id: 3, member: 1, at: 50, length: 250, thickness: 8, sides: 'positive', weld: 6 };
    const built = buildJoint(study('beamColumn', [doubler, { kind: 'opening', id: 4, part: 'endPlate', shape: 'circle', at: [85, 200], size: [30, 30] }]));
    if (!('input' in built)) throw new Error(built.blockedKey);
    expect(built.input.plates!.some((p) => p.id === 'doubler3')).toBe(true);
    expect(built.input.weldOverrides!.some((s) => s.part === 'doubler3' && s.to === 'm1/web')).toBe(true);
    const end = built.input.plates!.find((p) => p.id === 'endPlate')!;
    expect(end.openings).toHaveLength(1);
    const r = analyzeJointFe(built.input).cases[0]!;
    expect(r.analysis.stop).toBe('completed');
    expect(r.analysis.balance!.passes).toBe(true);
  }, 300_000);

  it('refuses one on a section it cannot go on, past the member, or outside its plate, naming it', () => {
    const angle = { ...defaultOperation('stiffener', 5, 1), member: 99 } as Operation;
    expect(buildJoint(study('beamColumn', [angle]))).toMatchObject({ blockedKey: 'jointStudy.operation.refused.section', operation: 5 });
    const far: Operation = { kind: 'stiffener', id: 6, member: 3, at: 5000, thickness: 10, sides: 'both', chamfer: 0, weld: null };
    expect(buildJoint(study('beamColumn', [far]))).toMatchObject({ blockedKey: 'jointStudy.operation.refused.beyond', operation: 6 });
    const farOnColumn: Operation = { kind: 'doubler', id: 9, member: 1, at: 9000, length: 300, thickness: 8, sides: 'positive', weld: 6 };
    expect(buildJoint(study('beamColumn', [farOnColumn]))).toMatchObject({ blockedKey: 'jointStudy.operation.refused.beyond', operation: 9 });
    const outside: Operation = { kind: 'opening', id: 7, part: 'endPlate', shape: 'rectangle', at: [0, 0], size: [50, 50] };
    expect(buildJoint(study('beamColumn', [outside]))).toMatchObject({ blockedKey: 'jointStudy.operation.refused.openingOutside', operation: 7 });
    const missing: Operation = { kind: 'opening', id: 8, part: 'nothing', shape: 'circle', at: [0, 0], size: [10, 10] };
    expect(buildJoint(study('beamColumn', [missing]))).toMatchObject({ blockedKey: 'jointStudy.operation.refused.noPlate', operation: 8 });
  }, 300_000);

  it('are read back from a saved study, and what is not an operation is dropped', () => {
    for (const kind of ['stiffener', 'doubler', 'opening'] as const) {
      const op = defaultOperation(kind, 1, 2, 'endPlate');
      expect(readOperation(JSON.parse(JSON.stringify(op)))).toEqual(op);
    }
    expect(readOperation({ kind: 'stiffener', id: 1, member: 2, at: 0, thickness: -1, chamfer: 0 })).toBeNull();
    expect(readOperation({ kind: 'drill' })).toBeNull();
  });
});
