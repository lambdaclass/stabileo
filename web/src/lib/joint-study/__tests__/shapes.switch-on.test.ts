/**
 * Members and plates of other shapes in the joint study: a tube welded round a tube, a coped beam,
 * a plate of its own on any wall, a click in the view that places an operation, and bolts checked
 * for tearing the plate out ahead of them.
 */
import { describe, expect, it } from 'vitest';
import { buildJoint } from '../build';
import { templateStudy, type JointTemplate } from '../scratch';
import { analyzeJointFe } from '../../connection/fe/kernel';
import { placed, readOperation, type Operation } from '../operations';
import { feSectionOf, pipeSection, profileSection } from '../sections';
import { readStudy, type JointStudy } from '../study';
import { balanced } from '../balance';
import type { Forces6 } from '../study';
import { sectionWalls } from '../../connection/fe/walls';
import { PIPE_FACETS, wallsOf } from '../../connection/fe/layout-kit';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };
const study = (template: JointTemplate, patch: Partial<JointStudy> = {}): JointStudy => ({ ...templateStudy(template, 1, 'J', names, 'C1'), quality: 'fast', findLimit: false, ...patch });

describe('circular hollow sections', () => {
  it('are read from the catalogue and walled as the engine walls them', () => {
    const s = profileSection('CHS 168.3x7.1');
    if (s?.shape !== 'pipe') throw new Error('not a pipe');
    expect(s.d).toBeCloseTo(0.1683, 12);
    expect(s.t).toBeCloseTo(0.0071, 12);
    expect(s.h).toBe(s.d);
    expect(feSectionOf({ shape: 'CHS', h: 0.1683, b: 0.1683, t: 0.0071 })).toEqual(pipeSection(0.1683, 0.0071));
    const walls = sectionWalls(s!);
    expect(walls).toHaveLength(PIPE_FACETS);
    expect(walls.map((w) => w.name)).toEqual(wallsOf(s!));
    const r = (0.1683 - 0.0071) / 2;
    for (const w of walls) for (const p of [w.from, w.to]) expect(Math.hypot(p[0], p[1])).toBeCloseTo(r, 12);
  });

  it('a post welded round a chord is cut to its saddle and carries its load', () => {
    const built = buildJoint(study('tubeTee'));
    if (!('input' in built)) throw new Error(built.blockedKey);
    const post = built.input.members.find((m) => m.id === 'm3')!;
    expect(post.fit?.sort()).toEqual(['m1', 'm2']);
    const welded = new Set(built.geometry.welds.filter((w) => w.plate.startsWith('m3/')).map((w) => w.plate));
    expect(welded.size).toBe(PIPE_FACETS);
    const r = analyzeJointFe(built.input).cases[0]!;
    expect(r.analysis.stop).toBe('completed');
    expect(r.analysis.balance!.passes).toBe(true);
    expect(r.checks.some((c) => c.kind === 'weldStrain' && c.part.startsWith('m3/'))).toBe(true);
  }, 300_000);
});

describe('a coped beam', () => {
  it('loses its top flange over the cope’s length, keeps it below, and is read back from a saved study', () => {
    const base = study('beamColumnWelded');
    const members = base.members.map((m) => (m.id === 3 ? { ...m, copes: [{ side: 'top' as const, length: 120, depth: 40 }] } : m));
    const shear: Record<number, Forces6> = { 3: [0, 0, 30, 0, 0, 0] };
    const bearing = Number(Object.keys(base.cases[0]!.forces).find((id) => Number(id) !== 3));
    const coped = { ...base, members, cases: [{ ...base.cases[0]!, forces: { ...shear, [bearing]: balanced(members, shear, bearing) } }] };
    const built = buildJoint(coped);
    if (!('input' in built)) throw new Error(built.blockedKey);
    const beam = built.input.members.find((m) => m.id === 'm3')!;
    expect(beam.copes).toEqual([{ side: 'top', length: 0.12, depth: 0.04 }]);
    const start = (id: string) => Math.min(...built.geometry.plates.find((p) => p.id === id)!.outline.map((q) => q[0]));
    expect(start('m3/topFlange') - start('m3/bottomFlange')).toBeCloseTo(0.12, 9);
    expect(built.geometry.plates.find((p) => p.id === 'm3/web')!.outline).toHaveLength(6);
    const back = readStudy(JSON.parse(JSON.stringify({ ...coped, members: coped.members.map((m) => (m.id === 3 ? { ...m, copes: [...m.copes!, { side: 'side', length: 1, depth: 1 }, { side: 'bottom', length: -5, depth: 10 }] } : m)) })))!;
    expect(back.members.find((m) => m.id === 3)!.copes).toEqual([{ side: 'top', length: 120, depth: 40 }]);
    expect(back.members.find((m) => m.id === 1)!.copes).toBeUndefined();
    const r = analyzeJointFe(built.input).cases[0]!;
    expect(r.analysis.stop).toBe('completed');
  }, 300_000);
});

describe('a plate of its own', () => {
  const free = (patch: Partial<Extract<Operation, { kind: 'plate' }>> = {}): Operation => ({ kind: 'plate', id: 7, member: 3, wall: 'web', at: 250, across: 0, side: 1, lay: 'along', width: 200, height: 80, thickness: 10, weld: null, ...patch });

  it('stands on a wall where it is put, welded at its foot, lies flat lapped and welded round, and is read back', () => {
    const along = buildJoint(study('beamColumn', { operations: [free()] }));
    if (!('input' in along)) throw new Error(along.blockedKey);
    const p = along.input.plates!.find((x) => x.id === 'plate7')!;
    expect(p.thickness).toBeCloseTo(0.01, 12);
    expect(Math.max(...p.outline.map((q) => q[0]))).toBeCloseTo(0.2, 9);
    expect(along.geometry.welds.some((w) => w.plate === 'plate7' && w.to === 'm3/web')).toBe(true);
    const flat = buildJoint(study('beamColumn', { operations: [free({ lay: 'flat', height: 150, weld: 5 })] }));
    if (!('input' in flat)) throw new Error(flat.blockedKey);
    expect(flat.input.weldOverrides!.some((s) => s.part === 'plate7' && s.to === 'm3/web' && s.kind === 'fillet')).toBe(true);
    const r = analyzeJointFe(along.input).cases[0]!;
    expect(r.analysis.stop).toBe('completed');
    expect(readOperation(JSON.parse(JSON.stringify(free({ side: -1, lay: 'across' }))))).toEqual(free({ side: -1, lay: 'across' }));
    expect(readOperation({ ...free(), width: -1 })).toBeNull();
  }, 300_000);

  it('is refused on a wall the member does not have, or too far from the node', () => {
    expect(buildJoint(study('beamColumn', { operations: [free({ wall: 'leftWeb' })] }))).toMatchObject({ operation: 7, blockedKey: 'jointStudy.operation.refused.wall' });
    expect(buildJoint(study('beamColumn', { operations: [free({ at: 5000 })] }))).toMatchObject({ operation: 7, blockedKey: 'jointStudy.operation.refused.beyond' });
  });
});

describe('a click in the view', () => {
  it('places an operation on the member wall or the plate clicked, and refuses what cannot take it', () => {
    const s = study('beamColumn');
    const built = buildJoint(s);
    if (!('input' in built)) throw new Error(built.blockedKey);
    const web = built.geometry.plates.find((p) => p.id === 'm3/web')!;
    const point: [number, number, number] = [web.origin[0] + web.u[0] * 0.3 + web.v[0] * 0.05, web.origin[1] + web.u[1] * 0.3 + web.v[1] * 0.05, web.origin[2] + web.u[2] * 0.3 + web.v[2] * 0.05];
    const [u, v] = [web.u, web.v];
    const normal: [number, number, number] = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const stiffener: Operation = { kind: 'stiffener', id: 1, member: 1, at: 0, thickness: 10, sides: 'both', chamfer: 15, weld: null };
    const at = (point[0] - 0) / 1e-3;
    expect(placed(stiffener, { plate: 'm3/web', point, normal }, built.geometry, s.members, s.origin)).toEqual({ member: 3, at: Math.round(at / 5) * 5 });
    const plate: Operation = { kind: 'plate', id: 2, member: 1, wall: 'web', at: 0, across: 0, side: 1, lay: 'along', width: 100, height: 50, thickness: 8, weld: null };
    const put = placed(plate, { plate: 'm3/web', point, normal }, built.geometry, s.members, s.origin) as Extract<Operation, { kind: 'plate' }>;
    expect(put.member).toBe(3);
    expect(put.wall).toBe('web');
    expect(Math.abs(put.side)).toBe(1);
    const flipped = placed(plate, { plate: 'm3/web', point, normal: normal.map((v) => -v) as [number, number, number] }, built.geometry, s.members, s.origin) as Extract<Operation, { kind: 'plate' }>;
    expect(flipped.side).toBe(-put.side);
    const opening: Operation = { kind: 'opening', id: 3, part: 'x', shape: 'circle', at: [0, 0], size: [20, 20] };
    expect(placed(opening, { plate: 'm3/web', point, normal }, built.geometry, s.members, s.origin)).toBeNull();
    const end = built.geometry.plates.find((p) => p.id === 'endPlate')!;
    const onEnd = placed(opening, { plate: 'endPlate', point: [end.origin[0] + end.u[0] * 0.05 + end.v[0] * 0.1, end.origin[1] + end.u[1] * 0.05 + end.v[1] * 0.1, end.origin[2] + end.u[2] * 0.05 + end.v[2] * 0.1], normal }, built.geometry, s.members, s.origin);
    expect(onEnd).toEqual({ part: 'endPlate', at: [50, 100] });
    expect(placed(stiffener, { plate: 'endPlate', point, normal }, built.geometry, s.members, s.origin)).toBeNull();
  });
});

describe('bolts and the plate ahead of them', () => {
  it('are checked for tearing out as well as bearing, with the clause and clear distance in the working', () => {
    const built = buildJoint(study('beamColumnCleat'));
    if (!('input' in built)) throw new Error(built.blockedKey);
    expect(built.input.bolts!.every((b) => b.tearOutFactor === 0.75 * 1.2)).toBe(true);
    const r = analyzeJointFe(built.input).cases[0]!;
    const tear = r.checks.filter((c) => c.kind === 'boltTearOut');
    expect(tear.length).toBeGreaterThan(0);
    for (const c of tear) {
      const bearing = r.checks.find((x) => x.kind === 'bearing' && x.part === c.part)!;
      expect(c.demand).toBe(bearing.demand);
      expect(c.capacity).toBeGreaterThan(0);
    }
  }, 300_000);
});
