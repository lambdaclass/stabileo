/**
 * A plate trimmed along a line: the outline cut and the side asked for kept, laid on joints of the
 * catalogue and analysed by the engine; marked with two clicks on the plate; and refused, naming
 * why, where the line misses the plate, takes it all, leaves it in pieces, or runs through an
 * opening or a bolt's hole.
 */
import { describe, expect, it } from 'vitest';
import { buildJoint } from '../build';
import { templateStudy, type JointTemplate } from '../scratch';
import { analyzeJointFe } from '../../connection/fe/kernel';
import { cornerTrim, defaultOperation, readOperation, trimBetween, trimOutline, type Operation } from '../operations';
import type { JointStudy } from '../study';
import type { FePlateInput, Vec3 } from '../../connection/fe/types';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };
const study = (template: JointTemplate, operations: Operation[] = []): JointStudy => ({ ...templateStudy(template, 1, 'J', names, 'C1'), quality: 'fast', findLimit: false, operations });
type Flat = [number, number];
const area = (loop: readonly Flat[]) => Math.abs(loop.reduce((s, q, i) => { const r = loop[(i + 1) % loop.length]!; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;
const square: Flat[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const mm = (p: Flat): Flat => [Math.round(p[0] * 1000), Math.round(p[1] * 1000)];
const plateOf = (template: JointTemplate, id: string): FePlateInput => {
  const built = buildJoint(study(template));
  if (!('input' in built)) throw new Error(built.blockedKey);
  return built.input.plates!.find((p) => p.id === id)!;
};
const world = (p: FePlateInput, [x, y]: Flat): Vec3 => [0, 1, 2].map((k) => p.origin[k]! + x * p.u[k]! + y * p.v[k]!) as Vec3;
const sideOf = (op: { from: Flat; to: Flat; keep: 1 | -1 }) => (p: Flat) => {
  const [a, b] = [op.from.map((v) => v / 1000), op.to.map((v) => v / 1000)] as [Flat, Flat];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  return (op.keep * (dx * (p[1] - a[1]) - dy * (p[0] - a[0]))) / Math.hypot(dx, dy);
};

describe('an outline cut along a line', () => {
  it('keeps the side asked for, the cut edge on the line', () => {
    const cut = trimOutline(square, (p) => 0.75 - p[0] - p[1] * 0.5);
    if (typeof cut === 'string') throw new Error(cut);
    expect(area(cut)).toBeCloseTo(0.5, 12);
    for (const q of cut) expect(0.75 - q[0] - q[1] * 0.5).toBeGreaterThanOrEqual(-1e-12);
  });

  it('takes a corner within half a millimetre of the line as on it, leaving no edge too short to mesh', () => {
    const cut = trimOutline(square, (p) => p[0] + p[1] - 1.0003);
    if (typeof cut === 'string') throw new Error(cut);
    for (const [i, q] of cut.entries()) {
      const r = cut[(i + 1) % cut.length]!;
      expect(Math.hypot(r[0] - q[0], r[1] - q[1])).toBeGreaterThan(5e-4);
    }
    expect(trimOutline(square, (p) => 1.0003 - p[0])).toBe('jointStudy.operation.refused.trimMisses');
  });

  it('refuses a line that misses the outline, takes it all, or leaves it in pieces', () => {
    expect(trimOutline(square, (p) => 2 - p[0])).toBe('jointStudy.operation.refused.trimMisses');
    expect(trimOutline(square, (p) => p[0] - 2)).toBe('jointStudy.operation.refused.trimAll');
    const u: Flat[] = [[0, 0], [3, 0], [3, 2], [2, 2], [2, 1], [1, 1], [1, 2], [0, 2]];
    expect(trimOutline(u, (p) => 1.5 - p[1])).toBe('jointStudy.operation.refused.trimSplits');
    expect(typeof trimOutline(u, (p) => 0.5 - p[1])).not.toBe('string');
  });

  it('starts from the sharpest corner of a plate taken off, at most 20 mm along each edge', () => {
    const wedge: Flat[] = [[0, 0], [0.4, 0], [0, 0.1]];
    const first = cornerTrim(wedge)!;
    const cut = trimOutline(wedge, sideOf(first));
    if (typeof cut === 'string') throw new Error(cut);
    expect(cut.some((q) => Math.hypot(q[0] - 0.4, q[1]) < 1e-9), 'the sharp corner is gone').toBe(false);
    expect(area(cut)).toBeGreaterThan(0.9 * area(wedge));
  });
});

describe('a trim of a plate of a joint', () => {
  it('cuts a corner off an end plate, and the joint is analysed with it', () => {
    const end = plateOf('beamColumn', 'endPlate');
    const first = cornerTrim(end.outline)!;
    const built = buildJoint(study('beamColumn', [{ kind: 'trim', id: 1, part: 'endPlate', ...first }]));
    if (!('input' in built)) throw new Error(`${built.blockedKey} ${built.message ?? ''}`);
    const trimmed = built.input.plates!.find((p) => p.id === 'endPlate')!;
    expect(trimmed.outline).toHaveLength(end.outline.length + 1);
    expect(area(trimmed.outline)).toBeLessThan(area(end.outline));
    expect(area(trimmed.outline)).toBeGreaterThan(0.95 * area(end.outline));
    const geometry = built.geometry.plates.find((p) => p.id === 'endPlate')!;
    expect(geometry.outline).toEqual(trimmed.outline);
    const r = analyzeJointFe(built.input).cases[0]!;
    expect(r.analysis.stop).toBe('completed');
    expect(r.analysis.balance!.passes).toBe(true);
  }, 300_000);

  it('keeps the other side when asked, and refuses what it cannot cut, naming the trim', () => {
    const end = plateOf('beamColumn', 'endPlate');
    const xs = end.outline.map((q) => q[0]), ys = end.outline.map((q) => q[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const trim = (id: number, from: Flat, to: Flat, keep: 1 | -1 = 1): Operation => ({ kind: 'trim', id, part: 'endPlate', from: mm(from), to: mm(to), keep });
    const corner = trim(1, [x0 + 0.03, y1], [x0, y1 - 0.03]);
    const both = ([1, -1] as const).map((keep) => buildJoint(study('beamColumn', [{ ...corner, keep } as Operation])));
    const laid = both.filter((b) => 'input' in b);
    expect(laid, 'one side takes the corner off').toHaveLength(1);
    const plate = (laid[0] as Extract<typeof laid[0], { input: unknown }>).input.plates!.find((p) => p.id === 'endPlate')!;
    expect(area(end.outline) - area(plate.outline)).toBeCloseTo(0.03 * 0.03 / 2, 9);
    expect(both.find((b) => !('input' in b)), 'the other keeps the corner alone, without the bolts').toMatchObject({ blockedKey: 'jointStudy.operation.refused.trimBolt', operation: 1 });
    const refused = (op: Operation, extra: Operation[] = []) => buildJoint(study('beamColumn', [...extra, op]));
    expect(refused(trim(2, [x1 + 0.1, y0], [x1 + 0.1, y1]))).toMatchObject({ blockedKey: 'jointStudy.operation.refused.trimMisses', operation: 2 });
    expect(refused(trim(3, [x1 + 0.1, y0], [x1 + 0.1, y1], -1))).toMatchObject({ blockedKey: 'jointStudy.operation.refused.trimAll', operation: 3 });
    expect(refused({ kind: 'trim', id: 4, part: 'endPlate', from: [10, 10], to: [10, 10], keep: 1 })).toMatchObject({ blockedKey: 'jointStudy.operation.refused.trimLine', operation: 4 });
    const lost = refused({ kind: 'trim', id: 5, part: 'nothing', from: [0, 0], to: [100, 0], keep: 1 });
    expect(lost).toMatchObject({ blockedKey: 'jointStudy.operation.refused.trimNoPlate', operation: 5 });
    expect('geometry' in lost && lost.geometry?.plates.find((p) => p.id === 'endPlate')?.outline, 'the joint is still seen, without the trim refused').toEqual(end.outline);
    const built = buildJoint(study('beamColumn'));
    if (!('input' in built)) throw new Error(built.blockedKey);
    const n = [end.u[1] * end.v[2] - end.u[2] * end.v[1], end.u[2] * end.v[0] - end.u[0] * end.v[2], end.u[0] * end.v[1] - end.u[1] * end.v[0]];
    const held = (built.input.bolts ?? []).find((b) => Math.abs(b.direction[0] * n[0]! + b.direction[1] * n[1]! + b.direction[2] * n[2]!) > 0.9)!;
    const r = held.position.map((v, k) => v - end.origin[k]!);
    const at: Flat = [r[0]! * end.u[0]! + r[1]! * end.u[1]! + r[2]! * end.u[2]!, r[0]! * end.v[0]! + r[1]! * end.v[1]! + r[2]! * end.v[2]!];
    expect(refused(trim(6, [at[0] + 0.004, y0], [at[0] + 0.004, y1]))).toMatchObject({ blockedKey: 'jointStudy.operation.refused.trimBolt', operation: 6 });
    const hole: Operation = { kind: 'opening', id: 7, part: 'endPlate', shape: 'circle', at: [85, 200], size: [30, 30] };
    expect(refused(trim(8, [0.085, y0], [0.085, y1]), [hole])).toMatchObject({ blockedKey: 'jointStudy.operation.refused.trimOpening', operation: 8 });
  }, 300_000);

  it('cuts a truss node’s gusset', () => {
    const gusset = plateOf('trussNode', 'gusset');
    const first = cornerTrim(gusset.outline)!;
    const built = buildJoint(study('trussNode', [{ kind: 'trim', id: 1, part: 'gusset', ...first }]));
    if (!('input' in built)) throw new Error(`${built.blockedKey} ${built.message ?? ''}`);
    expect(area(built.input.plates!.find((p) => p.id === 'gusset')!.outline)).toBeLessThan(area(gusset.outline));
  }, 300_000);
});

describe('a trim marked with two clicks', () => {
  it('runs through the two points, each on a corner within 10 mm, and keeps the larger side', () => {
    const built = buildJoint(study('beamColumn'));
    if (!('input' in built)) throw new Error(built.blockedKey);
    const end = built.input.plates!.find((p) => p.id === 'endPlate')!;
    const [a, b, c] = [end.outline[0]!, end.outline[1]!, end.outline[2]!];
    const near: Flat = [a[0] + 0.004, a[1] + 0.003];
    const mid: Flat = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
    const hit = (p: Flat) => ({ plate: 'endPlate', point: world(end, p), normal: [0, 0, 1] as Vec3 });
    for (const [first, second] of [[near, mid], [mid, near]] as const) {
      const change = trimBetween(hit(first), hit(second), built.geometry) as Extract<Operation, { kind: 'trim' }>;
      expect(change.part).toBe('endPlate');
      expect([change.from, change.to]).toContainEqual(mm(a));
      const op = { ...defaultOperation('trim', 1, 0, 'endPlate'), ...change } as Extract<Operation, { kind: 'trim' }>;
      const kept = trimOutline(end.outline, sideOf(op));
      if (typeof kept === 'string') throw new Error(kept);
      expect(area(kept), 'the larger side is kept').toBeGreaterThan(0.7 * area(end.outline));
    }
  });

  it('refuses two points on different plates, on a member, or on top of each other', () => {
    const built = buildJoint(study('beamColumn'));
    if (!('input' in built)) throw new Error(built.blockedKey);
    const end = built.input.plates!.find((p) => p.id === 'endPlate')!;
    const hit = (plate: string, p: Flat) => ({ plate, point: world(end, p), normal: [0, 0, 1] as Vec3 });
    expect(trimBetween(hit('endPlate', [0, 0]), hit('m1/web', [0.1, 0]), built.geometry)).toBeNull();
    expect(trimBetween(hit('m1/web', [0, 0]), hit('m1/web', [0.1, 0]), built.geometry)).toBeNull();
    expect(trimBetween(hit('endPlate', [0.05, 0.05]), hit('endPlate', [0.052, 0.05]), built.geometry)).toBeNull();
  });

  it('is read back from a saved study', () => {
    const op: Operation = { kind: 'trim', id: 3, part: 'gusset', from: [10, -20], to: [80, 15], keep: -1 };
    expect(readOperation(JSON.parse(JSON.stringify(op)))).toEqual(op);
    expect(readOperation({ kind: 'trim', id: 3, part: 'gusset', from: [10], to: [80, 15] })).toBeNull();
  });
});
