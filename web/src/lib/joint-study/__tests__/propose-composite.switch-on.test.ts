/**
 * Joints of a shed proposed from the members that meet: what carries the rest is the member most
 * of the others lie in one plane with, an I column is never turned to suit a gusset, roof bracing
 * goes onto the chord it lies in a plane with, and a purlin running over an angle chord rests on
 * it on a seat, the chord turned with a flat leg up and the purlin square to it.
 */
import { describe, expect, it } from 'vitest';
import { proposeConnections, carriersOf } from '../propose';
import { placedMember } from '../scratch';
import { buildJoint } from '../build';
import type { JointStudy, StudyMember } from '../study';

const at = (azimuth: number, elevation: number) => ({ azimuth, elevation, roll: 0 });
const study = (members: StudyMember[], supported = false): JointStudy => ({
  id: 1, name: 'J', origin: [0, 0, 0], members, connections: proposeConnections(members, supported),
  cases: [{ id: 'c', name: 'c', forces: {}, fromModel: false }], plate: { fy: 240, fu: 370 }, weldFexx: 480, quality: 'fast', findLimit: false,
});

describe('a joint of a shed proposed from its members', () => {
  it('at the top of a column takes the roof brace onto the chord and leaves the column as the model has it', () => {
    const column = { ...placedMember(1, 'Column', 'column', 'IPE 300', at(0, -90)) };
    const chord = placedMember(2, 'Chord', 'beam', 'L 76.2x76.2x9.5', at(180, 11.5));
    const strut = placedMember(3, 'Strut', 'beam', 'UPN 120', at(-90, 0));
    const brace = placedMember(4, 'Brace', 'brace', 'L 50.8x50.8x7.9', at(236, 6.3), true);
    const s = study([column, chord, strut, brace]);
    const node = s.connections.find((c) => c.kind === 'trussNode' && c.members.some((m) => m.id === 4));
    expect(node && 'to' in node ? node.to : null).toBe(2);
    const built = buildJoint(s);
    if (!('input' in built)) throw new Error(`${built.blockedKey} ${built.message ?? ''}`);
    expect(built.input.members.find((m) => m.id === 'm1')!.axes).toEqual(column.axes);
  });

  it('at the apex of a truss carries everything on a chord, not on the purlin over it', () => {
    const members = [
      placedMember(1, 'Chord 1', 'beam', 'L 76.2x76.2x9.5', at(180, -11.5)), placedMember(2, 'Chord 2', 'beam', 'L 76.2x76.2x9.5', at(0, -11.5)),
      placedMember(3, 'Post', 'column', 'L 50.8x50.8x7.9', at(0, -90), true), placedMember(4, 'Purlin', 'beam', 'UPN 120', at(90, 0)),
    ];
    expect(carriersOf(members)[0]!.profile).toBe('L 76.2x76.2x9.5');
    expect(study(members).connections.find((c) => c.member === 4)?.kind).toBe('seat');
  });

  it('seats a purlin running over an angle chord, the chord with a flat leg up and the purlin square to it', () => {
    const run = (id: number, name: string, profile: string, azimuth: number, elevation: number): StudyMember[] => {
      const first = placedMember(id, `${name} 1`, 'beam', profile, at(azimuth, elevation));
      const { placed: _, ...rest } = placedMember(id + 1, `${name} 2`, 'beam', profile, at(azimuth, elevation));
      return [first, { ...rest, end: 'end' }];
    };
    const s = study([...run(1, 'Chord', 'L 76.2x76.2x9.5', 0, 11.5), ...run(3, 'Purlin', 'UPN 120', 90, 0)]);
    expect(s.connections.map((c) => c.kind)).toContain('seat');
    const built = buildJoint(s);
    if (!('input' in built)) throw new Error(`${built.blockedKey} ${built.message ?? ''}`);
    const seat = built.input.members.find((m) => m.id.startsWith('seat'))!;
    expect(seat.axes[2][2]).toBeGreaterThan(0.95);
    const purlin = built.input.members.find((m) => m.id === 'm3' || m.id === 'm4')!;
    expect(Math.abs(purlin.axes[2][0] * seat.axes[2][0] + purlin.axes[2][1] * seat.axes[2][1] + purlin.axes[2][2] * seat.axes[2][2])).toBeGreaterThan(0.999);
    expect(built.geometry.welds.some((w) => w.plate.startsWith('seat'))).toBe(true);
  });
});
