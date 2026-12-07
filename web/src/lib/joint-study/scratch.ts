/**
 * A joint made from scratch: a few members placed by their directions, a first way to join them
 * and one combination of forces to start from. Everything in it is then changed in the study:
 * the profiles, the directions, the members themselves, each connection and the forces.
 */
import { proposeConnections } from './propose';
import { profileSection } from './sections';
import { placedAxes, type Forces6, type JointStudy, type StudyMember } from './study';

export const JOINT_TEMPLATES = ['beamColumn', 'beamColumnWeb', 'beamBeam', 'knee', 'apex', 'splice', 'base', 'brace'] as const;
export type JointTemplate = (typeof JOINT_TEMPLATES)[number];

export const SCRATCH_STEEL = { fy: 235, fu: 370 };

type Placed = NonNullable<StudyMember['placed']>;
type Names = Record<'column' | 'beam' | 'brace' | 'rafter' | 'girder', string>;

/** A member of the profile given, leaving the joint as `placed` says. */
export function placedMember(id: number, name: string, kind: StudyMember['kind'], profile: string, placed: Placed, pinned = false): StudyMember {
  return { id, name, kind, profile, section: profileSection(profile), ...SCRATCH_STEEL, axes: placedAxes(placed), end: 'start', placed, ...(pinned ? { pinned: true } : {}) };
}

const at = (azimuth: number, elevation: number, roll = 0): Placed => ({ azimuth, elevation, roll });
const UP = at(0, 90), DOWN = at(0, -90);

function membersOf(template: JointTemplate, n: Names): { members: StudyMember[]; loaded: [number, Forces6][]; supported?: boolean } {
  const column = (id: number, placed: Placed, label = n.column) => placedMember(id, label, 'column', 'HEB 200', placed);
  const beam = (id: number, placed: Placed, label = n.beam, profile = 'IPE 300') => placedMember(id, label, 'beam', profile, placed);
  const bending: Forces6 = [0, 0, 30, 0, 50, 0];
  switch (template) {
    case 'beamColumn': return { members: [column(1, DOWN, `${n.column} 1`), column(2, UP, `${n.column} 2`), beam(3, at(0, 0))], loaded: [[3, bending]] };
    case 'beamColumnWeb': return { members: [column(1, DOWN, `${n.column} 1`), column(2, UP, `${n.column} 2`), beam(3, at(90, 0), n.beam, 'IPE 200')], loaded: [[3, [0, 0, 40, 0, 0, 0]]] };
    case 'beamBeam': return { members: [beam(1, at(180, 0), `${n.girder} 1`, 'IPE 400'), beam(2, at(0, 0), `${n.girder} 2`, 'IPE 400'), beam(3, at(90, 0), n.beam, 'IPE 200')], loaded: [[3, [0, 0, 40, 0, 0, 0]]] };
    case 'knee': return { members: [column(1, DOWN), beam(2, at(0, 10), n.rafter)], loaded: [[2, bending]] };
    case 'apex': return { members: [beam(1, at(0, -10), `${n.rafter} 1`), beam(2, at(180, -10), `${n.rafter} 2`)], loaded: [[1, bending]] };
    case 'splice': return { members: [beam(1, at(0, 0), `${n.beam} 1`), beam(2, at(180, 0), `${n.beam} 2`)], loaded: [[1, bending]] };
    case 'base': return { members: [column(1, UP)], loaded: [[1, [-300, 0, 20, 0, 20, 0]]], supported: true };
    case 'brace': return {
      members: [column(1, DOWN, `${n.column} 1`), column(2, UP, `${n.column} 2`), beam(3, at(0, 0)), placedMember(4, n.brace, 'brace', 'L 100x100x10', at(0, 45), true)],
      loaded: [[3, [0, 0, 20, 0, 0, 0]], [4, [60, 0, 0, 0, 0, 0]]],
    };
  }
}

export function templateStudy(template: JointTemplate, id: number, name: string, names: Names, caseName: string): JointStudy {
  const { members, loaded, supported = false } = membersOf(template, names);
  return {
    id, name, source: null, origin: [0, 0, 0], members,
    connections: proposeConnections(members, supported),
    cases: [{ id: 'c1', name: caseName, forces: Object.fromEntries(loaded) }],
    plate: { fy: 240, fu: 370 }, weldFexx: 480, quality: 'normal', findLimit: true,
  };
}
