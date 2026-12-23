/**
 * Joint studies made from scratch: each starting joint builds into a model the engine assembles,
 * a member placed by its angles points where they say, and a stored study comes back as saved.
 */
import { describe, expect, it } from 'vitest';
import { buildJoint } from '../build';
import { JOINT_TEMPLATES, templateStudy } from '../scratch';
import { directionOf, migrateJointStudies, placedAxes, JOINT_STUDIES_SCHEMA_VERSION } from '../study';
import { analyzeJointFe } from '../../connection/fe/kernel';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };

describe('a joint made from scratch', () => {
  it.each(JOINT_TEMPLATES)('builds the %s joint into a model the engine assembles', (template) => {
    const study = templateStudy(template, 1, template, names, 'C1');
    expect(study.connections.length).toBeGreaterThan(0);
    const built = buildJoint(study);
    if (!('input' in built)) throw new Error(`${template}: ${built.blockedKey} ${built.message ?? ''}`);
    expect(built.left).toEqual([]);
    expect(built.geometry.plates.length).toBeGreaterThan(0);
  });

  it('starts a beam to column joint with forces in balance, the column taking those of the beam', () => {
    const study = templateStudy('beamColumn', 1, 'J', names, 'C1');
    const column = study.cases[0]!.forces[1]!;
    expect(Math.hypot(...column.slice(0, 3)), 'the column takes the beam\'s shear').toBeCloseTo(30, 0);
    const built = buildJoint({ ...study, quality: 'fast', findLimit: false });
    if (!('input' in built)) throw new Error(built.blockedKey);
    const c = analyzeJointFe(built.input).cases[0]!;
    expect(c.analysis.stop).toBe('completed');
    expect(c.passes).toBe(true);
    expect(Math.hypot(...c.unbalancedForce)).toBeCloseTo(0, 3);
  }, 180_000);

  it.each(JOINT_TEMPLATES)('analyses the %s joint under the forces it starts with', (template) => {
    const study = templateStudy(template, 1, template, names, 'C1');
    const built = buildJoint({ ...study, quality: 'fast', findLimit: false });
    if (!('input' in built)) throw new Error(`${template}: ${built.blockedKey}`);
    const c = analyzeJointFe(built.input).cases[0]!;
    expect(c.analysis.stop, `${template}: ${c.analysis.failure}`).toBe('completed');
    expect(c.passes, `${template}: η ${c.utilization}`).toBe(true);
  }, 180_000);

  it('analyses a brace on its gusset beside a beam without the parts clashing', () => {
    const study = templateStudy('brace', 1, 'J', names, 'C1');
    const built = buildJoint({ ...study, quality: 'fast', findLimit: false });
    if (!('input' in built)) throw new Error(built.blockedKey);
    const c = analyzeJointFe(built.input).cases[0]!;
    expect(c.analysis.stop).toBe('completed');
    expect(c.passes).toBe(true);
    expect(built.geometry.welds.some((w) => w.plate === 'gusset~4')).toBe(true);
  }, 180_000);

  it('points a member where its angles say, and reads the angles back', () => {
    const axes = placedAxes({ azimuth: 90, elevation: 30, roll: 0 });
    expect(axes[0][0]).toBeCloseTo(0, 12);
    expect(axes[0][1]).toBeCloseTo(Math.cos(Math.PI / 6), 12);
    expect(axes[0][2]).toBeCloseTo(0.5, 12);
    const back = directionOf({ axes, end: 'start' });
    expect(back.azimuth).toBeCloseTo(90, 9);
    expect(back.elevation).toBeCloseTo(30, 9);
    expect(directionOf({ axes, end: 'end' }).elevation).toBeCloseTo(-30, 9);
  });

  it('says what is missing before it can build', () => {
    const study = templateStudy('beamColumn', 1, 'J', names, 'C1');
    expect(buildJoint({ ...study, cases: [] })).toEqual({ blockedKey: 'jointStudy.blocked.noCases' });
    expect(buildJoint({ ...study, members: [] })).toEqual({ blockedKey: 'jointStudy.blocked.noMembers' });
    expect(buildJoint({ ...study, cases: [{ id: 'c', name: 'c', forces: { 3: [Number.NaN, 0, 0, 0, 0, 0] } }] })).toEqual({ blockedKey: 'jointStudy.blocked.badForces' });
  });
});

describe('the joint studies of a saved project', () => {
  it('come back as saved, and one that cannot be read is left out', () => {
    const study = templateStudy('brace', 7, 'Brace', names, 'C1');
    const back = migrateJointStudies(JSON.parse(JSON.stringify({ version: 1, studies: [study, { id: 8, name: 'broken' }, study] })));
    expect(back).toEqual({ version: JOINT_STUDIES_SCHEMA_VERSION, studies: [JSON.parse(JSON.stringify(study))] });
    expect(migrateJointStudies(undefined)).toBeUndefined();
    expect(migrateJointStudies({ studies: [] })).toBeUndefined();
  });
});
