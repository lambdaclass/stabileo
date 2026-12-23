/**
 * A joint made from scratch: a few members placed by their directions, a first way to join them
 * and one combination of forces to start from. Everything in it is then changed in the study:
 * the profiles, the directions, the members themselves, each connection and the forces.
 */
import { fitConnection, proposeConnections } from './propose';
import { defaultConnection, type Connection, type EndPlateConnection } from './connections';
import { profileSection } from './sections';
import { placedAxes, type Forces6, type JointStudy, type StudyMember } from './study';
import { balanced } from './balance';
import { jointFeLayout } from '../connection/fe/layout';
import { partForces, partsOf } from './parts';

/** The joints a study can start from, by the shape of what meets. */
export const JOINT_GROUPS = {
  beamColumn: ['beamColumn', 'beamColumnFlush', 'beamColumnHaunch', 'beamColumnWelded', 'beamColumnCleat', 'beamColumnWeb', 'beamColumnCross'],
  beamBeam: ['beamBeam', 'beamBeamBoth'],
  frame: ['knee', 'kneeHaunch', 'apex'],
  splices: ['splice', 'spliceEndPlate', 'columnSplice', 'columnOnBeam', 'columnCap'],
  bases: ['base', 'baseBlock', 'baseRibs', 'baseCross', 'baseHollow', 'baseBrace'],
  trusses: ['brace', 'trussNode', 'tubeTee', 'purlinSeat', 'ridgePurlins'],
} as const;
export type JointGroup = keyof typeof JOINT_GROUPS;
export type JointTemplate = (typeof JOINT_GROUPS)[JointGroup][number];
export const JOINT_TEMPLATES: readonly JointTemplate[] = Object.values(JOINT_GROUPS).flat();

export const SCRATCH_STEEL = { fy: 235, fu: 370 };

type Placed = NonNullable<StudyMember['placed']>;
export type TemplateNames = Record<'column' | 'beam' | 'brace' | 'rafter' | 'girder' | 'chord' | 'diagonal' | 'post' | 'purlin', string>;

/** A member of the profile given, leaving the joint as `placed` says. */
export function placedMember(id: number, name: string, kind: StudyMember['kind'], profile: string, placed: Placed, pinned = false): StudyMember {
  return { id, name, kind, profile, section: profileSection(profile), ...SCRATCH_STEEL, axes: placedAxes(placed), end: 'start', placed, ...(pinned ? { pinned: true } : {}) };
}

const at = (azimuth: number, elevation: number, roll = 0): Placed => ({ azimuth, elevation, roll });

/** The other length of a member that goes on through the joint: the same section in the same place, ending at the node instead of starting there. */
function onwards(m: StudyMember): StudyMember {
  const { placed: _, ...rest } = m;
  return { ...rest, end: 'end' };
}
const UP = at(0, 90), DOWN = at(0, -90);
const RIDGE_SLOPE = 11.31;

type Made = { members: StudyMember[]; loaded: [number, Forces6][]; supported?: boolean; tweak?: (c: Connection) => Connection; connections?: Connection[] };

function membersOf(template: JointTemplate, n: TemplateNames): Made {
  const column = (id: number, placed: Placed, label = n.column, profile = 'HEB 200') => placedMember(id, label, 'column', profile, placed);
  const beam = (id: number, placed: Placed, label = n.beam, profile = 'IPE 300') => placedMember(id, label, 'beam', profile, placed);
  const angle = (id: number, label: string, kind: StudyMember['kind'], profile: string, placed: Placed, pinned = true) => placedMember(id, label, kind, profile, placed, pinned);
  const bending: Forces6 = [0, 0, 30, 0, 50, 0];
  const through = (label = n.column, profile = 'HEB 200') => [column(1, DOWN, `${label} 1`, profile), column(2, UP, `${label} 2`, profile)];
  const end = (patch: Partial<EndPlateConnection>) => (c: Connection) => (c.kind === 'endPlate' ? { ...c, ...patch } : c);
  switch (template) {
    case 'beamColumn': return { members: [...through(), beam(3, at(0, 0))], loaded: [[3, bending]] };
    case 'beamColumnFlush': return { members: [...through(), beam(3, at(0, 0))], loaded: [[3, [0, 0, 30, 0, 30, 0]]], tweak: end({ extension: 'none' }) };
    case 'beamColumnHaunch': return { members: [...through(), beam(3, at(0, 0))], loaded: [[3, [0, 0, 40, 0, 70, 0]]], tweak: end({ extension: 'top', haunch: { depth: 150, length: 450 } }) };
    case 'beamColumnWelded': return { members: [...through(), beam(3, at(0, 0))], loaded: [[3, bending]], tweak: (c) => (c.kind === 'endPlate' ? defaultConnection('welded', c.id, c.member, c.to) : c) };
    case 'beamColumnCleat': return { members: [...through(), beam(3, at(0, 0))], loaded: [[3, [0, 0, 50, 0, 0, 0]]], tweak: (c) => (c.kind === 'endPlate' ? defaultConnection('cleat', c.id, c.member, c.to) : c) };
    case 'beamColumnWeb': return { members: [...through(), beam(3, at(90, 0), n.beam, 'IPE 200')], loaded: [[3, [0, 0, 40, 0, 0, 0]]] };
    case 'beamColumnCross': return { members: [...through(), beam(3, at(0, 0), `${n.beam} 1`), beam(4, at(180, 0), `${n.beam} 2`)], loaded: [[3, bending], [4, [0, 0, 30, 0, 40, 0]]] };
    case 'beamBeam': return { members: [beam(1, at(180, 0), `${n.girder} 1`, 'IPE 400'), beam(2, at(0, 0), `${n.girder} 2`, 'IPE 400'), beam(3, at(90, 0), n.beam, 'IPE 200')], loaded: [[3, [0, 0, 30, 0, 0, 0]]] };
    case 'beamBeamBoth': return { members: [beam(1, at(180, 0), `${n.girder} 1`, 'IPE 400'), beam(2, at(0, 0), `${n.girder} 2`, 'IPE 400'), beam(3, at(90, 0), `${n.beam} 1`, 'IPE 200'), beam(4, at(270, 0), `${n.beam} 2`, 'IPE 200')], loaded: [[3, [0, 0, 30, 0, 0, 0]], [4, [0, 0, 25, 0, 0, 0]]] };
    case 'knee': return { members: [column(1, DOWN), beam(2, at(0, 10), n.rafter)], loaded: [[2, bending]] };
    case 'kneeHaunch': return { members: [column(1, DOWN, n.column, 'HEB 240'), beam(2, at(0, 10), n.rafter)], loaded: [[2, [0, 0, 50, 0, 80, 0]]], tweak: end({ extension: 'top', haunch: { depth: 150, length: 450 } }) };
    case 'apex': return { members: [beam(1, at(0, -10), `${n.rafter} 1`), beam(2, at(180, -10), `${n.rafter} 2`)], loaded: [[1, bending]] };
    case 'splice': return { members: [beam(1, at(0, 0), `${n.beam} 1`), beam(2, at(180, 0), `${n.beam} 2`)], loaded: [[1, bending]] };
    case 'spliceEndPlate': return { members: [beam(1, at(0, 0), `${n.beam} 1`), beam(2, at(180, 0), `${n.beam} 2`)], loaded: [[1, bending]], tweak: (c) => (c.kind === 'splice' ? defaultConnection('endPlate', c.id, c.member, c.to) : c) };
    case 'columnSplice': return { members: [column(1, DOWN, `${n.column} 1`), column(2, UP, `${n.column} 2`)], loaded: [[2, [-200, 0, 10, 0, 20, 0]]], tweak: (c) => (c.kind === 'endPlate' ? defaultConnection('splice', c.id, c.member, c.to) : c) };
    case 'columnOnBeam': return { members: [beam(1, at(180, 0), `${n.beam} 1`, 'IPE 400'), beam(2, at(0, 0), `${n.beam} 2`, 'IPE 400'), column(3, UP)], loaded: [[3, [-150, 0, 5, 0, 5, 0]]] };
    case 'columnCap': return { members: [beam(1, at(180, 0), `${n.beam} 1`, 'IPE 400'), beam(2, at(0, 0), `${n.beam} 2`, 'IPE 400'), column(3, DOWN)], loaded: [[3, [-150, 0, 5, 0, 5, 0]]] };
    case 'baseHollow': return { members: [column(1, UP, n.column, 'SHS 180x180x8')], loaded: [[1, [-250, 0, 15, 0, 20, 0]]], supported: true };
    case 'baseBlock': return { members: [column(1, UP)], loaded: [[1, [-300, 0, 20, 0, 20, 0]]], supported: true, tweak: (c) => (c.kind === 'basePlate' ? { ...c, block: { margin: 150, depth: 600 } } : c) };
    case 'base': return { members: [column(1, UP)], loaded: [[1, [-300, 0, 20, 0, 20, 0]]], supported: true };
    case 'baseRibs': return { members: [column(1, UP)], loaded: [[1, [-300, 0, 30, 0, 60, 0]]], supported: true, tweak: (c) => (c.kind === 'basePlate' ? { ...c, length: 400, width: 400, ribs: { layout: 'web', t: 12, height: 150 } } : c) };
    case 'baseCross': return { members: [column(1, UP)], loaded: [[1, [-300, 0, 30, 0, 60, 0]]], supported: true, tweak: (c) => (c.kind === 'basePlate' ? { ...c, length: 450, width: 450, anchors: 4, ribs: { layout: 'cross', t: 12, height: 150 } } : c) };
    case 'baseBrace': return { members: [column(1, UP), angle(2, n.brace, 'brace', 'L 80x80x8', at(0, 45))], loaded: [[1, [-200, 0, 10, 0, 0, 0]], [2, [-50, 0, 0, 0, 0, 0]]], supported: true };
    case 'brace': return {
      members: [column(1, DOWN, `${n.column} 1`), column(2, UP, `${n.column} 2`), beam(3, at(0, 0)), angle(4, n.brace, 'brace', 'L 100x100x10', at(0, 45))],
      loaded: [[3, [0, 0, 20, 0, 0, 0]], [4, [60, 0, 0, 0, 0, 0]]],
    };
    case 'purlinSeat': return {
      members: [onwards(angle(1, `${n.chord} 1`, 'beam', 'L 80x80x8', at(0, 10), false)), angle(2, `${n.chord} 2`, 'beam', 'L 80x80x8', at(0, 10), false), onwards(placedMember(3, `${n.purlin} 1`, 'beam', 'UPN 120', at(90, 0))), placedMember(4, `${n.purlin} 2`, 'beam', 'UPN 120', at(90, 0))],
      loaded: [[3, [0, 0, -6, 0, 0, 0]], [4, [0, 0, 6, 0, 0, 0]], [2, [-40, 0, 0, 0, 0, 0]]],
    };
    case 'ridgePurlins': {
      const pair = { profileName: 'UPN 120', arrangement: 'ridgeBack', gapMm: 200, tiltDeg: RIDGE_SLOPE };
      const purlins = [onwards(placedMember(3, `${n.purlin} 1`, 'beam', 'UPN 120', at(90, 0))), placedMember(4, `${n.purlin} 2`, 'beam', 'UPN 120', at(90, 0))].flatMap((m) => partsOf(m, pair) ?? [m]);
      const shear = 6, thrust = -(2 * shear) / Math.sin((RIDGE_SLOPE * Math.PI) / 180);
      return {
        members: [angle(1, `${n.chord} 1`, 'beam', 'L 80x80x8', at(180, -RIDGE_SLOPE), false), angle(2, `${n.chord} 2`, 'beam', 'L 80x80x8', at(0, -RIDGE_SLOPE), false), ...purlins],
        loaded: [[2, [thrust / 2, 0, 0, 0, 0, 0]], ...purlins.map((m): [number, Forces6] => [m.id, partForces(m, [0, 0, m.end === 'end' ? -shear : shear, 0, 0, 0])])],
      };
    }
    case 'tubeTee': return {
      members: [onwards(placedMember(1, `${n.chord} 1`, 'beam', 'CHS 168.3x7.1', at(0, 0))), placedMember(2, `${n.chord} 2`, 'beam', 'CHS 168.3x7.1', at(0, 0)), placedMember(3, n.post, 'column', 'CHS 88.9x5.5', UP, true)],
      loaded: [[3, [-60, 0, 0, 0, 0, 0]], [2, [-80, 0, 0, 0, 0, 0]]],
      connections: [defaultConnection('welded', 1, 3, 1)],
    };
    case 'trussNode': return {
      members: [onwards(angle(1, `${n.chord} 1`, 'beam', 'L 80x80x8', at(0, 0), false)), angle(2, `${n.chord} 2`, 'beam', 'L 80x80x8', at(0, 0), false), angle(3, `${n.diagonal} 1`, 'brace', 'L 60x60x6', at(0, -45)), angle(4, n.post, 'column', 'L 60x60x6', DOWN), angle(5, `${n.diagonal} 2`, 'brace', 'L 60x60x6', at(180, -45))],
      loaded: [[1, [-80, 0, 0, 0, 0, 0]], [2, [-40, 0, 0, 0, 0, 0]], [3, [30, 0, 0, 0, 0, 0]], [4, [-20, 0, 0, 0, 0, 0]], [5, [20, 0, 0, 0, 0, 0]]],
    };
  }
}

export function templateStudy(template: JointTemplate, id: number, name: string, names: TemplateNames, caseName: string): JointStudy {
  const { members, loaded, supported = false, tweak, connections: given } = membersOf(template, names);
  const proposed = given ? given.map((c) => fitConnection(c, members)) : proposeConnections(members, supported);
  const connections = tweak ? proposed.map((c) => fitConnection(tweak(c), members)) : proposed;
  const forces: Record<number, Forces6> = Object.fromEntries(loaded);
  const laid = jointFeLayout({ origin: [0, 0, 0], members, connections, cases: [] });
  const bearing = 'input' in laid && laid.input.bearing ? Number(laid.input.bearing.slice(1)) : null;
  if (bearing !== null) forces[bearing] = balanced(members, forces, bearing);
  for (const k of Object.keys(forces)) forces[Number(k)] = forces[Number(k)]!.map((v) => Math.round(v * 100) / 100 || 0) as Forces6;
  return {
    id, name, source: null, origin: [0, 0, 0], members, connections,
    cases: [{ id: 'c1', name: caseName, forces }],
    plate: { fy: 240, fu: 370 }, weldFexx: 480, quality: 'normal', findLimit: true,
  };
}

/** The names a starting joint gives its members, in the reader's language. */
export const templateNames = (t: (key: string) => string): TemplateNames => ({
  column: t('jointStudy.role.column'), beam: t('jointStudy.role.beam'), brace: t('jointStudy.role.brace'), rafter: t('jointStudy.name.rafter'), girder: t('jointStudy.name.girder'),
  chord: t('jointStudy.name.chord'), diagonal: t('jointStudy.name.diagonal'), post: t('jointStudy.name.post'), purlin: t('jointStudy.name.purlin'),
});
