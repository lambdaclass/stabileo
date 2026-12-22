import { describe, expect, it } from 'vitest';
import { buildJoint } from '../../build';
import { JOINT_TEMPLATES, templateStudy } from '../../scratch';
import { ANGLES, inStock, leverKey, leversOf, stepsOf } from '../levers';
import { DEFAULT_PREFERENCES } from '../preferences';
import { defaultConnection, type EndPlateConnection, type FinPlateConnection } from '../../connections';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };
const WALL = /^m\d+\//;

describe('the levers of a joint', () => {
  it('reach every bolt and every plate of a connection, in every starting joint', () => {
    for (const template of JOINT_TEMPLATES) {
      const study = templateStudy(template, 1, template, names, 'C1');
      const built = buildJoint(study);
      if (!('input' in built)) continue;
      const unreached = [
        ...(built.input.bolts ?? []).map((b) => b.id),
        ...(built.input.plates ?? []).map((p) => p.id).filter((id) => !WALL.test(id) && !/^(haunch|stiffener\d\d|rib)/.test(id.split('~')[0]!)),
      ].filter((id) => leversOf(id, study).length === 0);
      expect(unreached, template).toEqual([]);
    }
  });

  it('take a bolt bearing on a plate to the bolts first and the plate after', () => {
    const base = templateStudy('beamColumn', 1, 'J', names, 'C1');
    const first = base.connections[0]!;
    const fin = defaultConnection('finPlate', first.id, first.member, (first as { to: number }).to);
    const study = { ...base, connections: [fin, ...base.connections.slice(1)] };
    const built = buildJoint(study);
    if (!('input' in built)) throw new Error('not built');
    const bolt = built.input.bolts!.find((b) => /^b\d+(~|$)/.test(b.id) && leversOf(b.id, study)[0]?.connection === fin.id)!.id;
    const plate = built.input.plates!.find((p) => p.id.startsWith('tab'))!.id;
    expect(leversOf(`${bolt}@${plate}`, study).map(leverKey)).toEqual([`${fin.id}:join`, `${fin.id}:plateT`]);
  });

  it('step bolts by rows before diameter, unless the fewest bolts is asked for, and never past the stock', () => {
    const c: FinPlateConnection = { id: 1, kind: 'finPlate', member: 2, to: 1, plateT: 10, height: null, supportWeld: { type: 'fillet', leg: 6, sides: 'both' }, join: { by: 'bolts', d: 20, grade: 'A325', rows: 3 } };
    const lever = { connection: 1, path: 'join' as const };
    const [first, second] = stepsOf(c, lever, 1, DEFAULT_PREFERENCES) as FinPlateConnection[];
    expect(first!.join).toMatchObject({ d: 20, rows: 4 });
    expect(second!.join).toMatchObject({ d: 24, rows: 3 });
    const fewest = stepsOf(c, lever, 1, { ...DEFAULT_PREFERENCES, objective: 'bolts' }) as FinPlateConnection[];
    expect(fewest[0]!.join).toMatchObject({ d: 24, rows: 3 });
    const top = { ...c, join: { ...c.join, d: 24, rows: 10 } } as FinPlateConnection;
    expect(stepsOf(top, lever, 1, DEFAULT_PREFERENCES)).toEqual([]);
    const two = { ...c, join: { ...c.join, d: 16, rows: 2 } } as FinPlateConnection;
    expect(stepsOf(two, lever, -1, DEFAULT_PREFERENCES)).toEqual([]);
  });

  it('step plates through the stock of thicknesses and welds through the legs', () => {
    const c: EndPlateConnection = { id: 3, kind: 'endPlate', member: 2, to: 1, plateT: 16, width: null, height: null, gauge: null, join: { by: 'bolts', d: 20, grade: 'A325', rows: 2 }, flangeWeld: { type: 'fillet', leg: 8, sides: 'both' }, webWeld: { type: 'fillet', leg: 6, sides: 'both' }, stiffeners: false };
    expect((stepsOf(c, { connection: 3, path: 'plateT' }, 1, DEFAULT_PREFERENCES)[0] as EndPlateConnection).plateT).toBe(20);
    expect((stepsOf(c, { connection: 3, path: 'plateT' }, -1, DEFAULT_PREFERENCES)[0] as EndPlateConnection).plateT).toBe(12);
    expect((stepsOf(c, { connection: 3, path: 'flangeWeld' }, 1, DEFAULT_PREFERENCES)[0] as EndPlateConnection).flangeWeld.leg).toBe(10);
    expect((stepsOf(c, { connection: 3, path: 'stiffeners' }, 1, DEFAULT_PREFERENCES)[0] as EndPlateConnection).stiffeners).toBe(true);
    expect(stepsOf({ ...c, stiffeners: true }, { connection: 3, path: 'stiffeners' }, 1, DEFAULT_PREFERENCES)).toEqual([]);
  });

  it('bring a study to the stock: the grade asked for and the smallest size in stock at least each one', () => {
    const study = templateStudy('beamColumn', 1, 'J', names, 'C1');
    const stocked = inStock(study, { ...DEFAULT_PREFERENCES, grade: 'A490', diameters: [16, 24], thicknesses: [12, 25] });
    for (const c of stocked.connections) {
      const any = c as unknown as Record<string, { by?: string; d?: number; grade?: string } | number>;
      if (typeof any.plateT === 'number') expect([12, 25]).toContain(any.plateT);
      const join = any.join as { by?: string; d?: number; grade?: string } | undefined;
      if (join?.by === 'bolts') { expect(join.grade).toBe('A490'); expect([16, 24]).toContain(join.d); }
    }
    expect(ANGLES.length).toBeGreaterThan(3);
  });
});
