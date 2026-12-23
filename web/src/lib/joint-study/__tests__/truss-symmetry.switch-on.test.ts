/**
 * Truss nodes laid as a detailer lays them: a node and its mirror image give mirrored joints, though
 * their angles keep the same local axes, as the members of a model do on both halves of a roof (a
 * node all in one plane is its own mirror in that plane, so either face of its gusset is); at
 * an apex both chords end on the gusset alike, joined alike, their bolts from the cut; and the
 * bolts of a chord stand together at three diameters, not spread along the gusset.
 */
import { describe, expect, it } from 'vitest';
import { proposeConnections } from '../propose';
import { placedMember } from '../scratch';
import { buildJoint } from '../build';
import type { JointStudy, StudyMember } from '../study';
import type { FeJointInput, Vec3 } from '../../connection/fe/types';

const at = (azimuth: number, elevation: number) => ({ azimuth, elevation, roll: 0 });
const study = (members: StudyMember[]): JointStudy => ({
  id: 1, name: 'J', source: null, origin: [0, 0, 0], members, connections: proposeConnections(members, false),
  cases: [{ id: 'c', name: 'c', forces: {}, fromModel: false }], plate: { fy: 240, fu: 370 }, weldFexx: 480, quality: 'fast', findLimit: false,
});
const laid = (members: StudyMember[]): FeJointInput & { bolts: NonNullable<FeJointInput['bolts']> } => {
  const built = buildJoint(study(members));
  if (!('input' in built)) throw new Error(`${built.blockedKey} ${built.message ?? ''}`);
  return { ...built.input, bolts: built.input.bolts ?? [] };
};
const mirrored = (p: Vec3): Vec3 => [-p[0], p[1], p[2]];
const near = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-3;
const CHORD = 'L 76.2x76.2x9.5', BAR = 'L 50.8x50.8x7.9';

/** A chord going on through the node at `slope`, a post and a diagonal, each `side` of the node. */
function chordNode(side: 1 | -1): StudyMember[] {
  const az = side > 0 ? 0 : 180;
  const { placed: _, ...on } = placedMember(2, 'Chord 2', 'beam', CHORD, at(az, 0));
  return [
    placedMember(1, 'Chord 1', 'beam', CHORD, at(az, 0)), { ...on, end: 'end' },
    placedMember(3, 'Post', 'column', BAR, at(0, -90), true),
    placedMember(4, 'Diagonal', 'brace', BAR, at(az, -40), true),
  ];
}

describe('a truss node and its mirror image', () => {
  it('are laid mirrored, every bolt where the mirror of the other’s is', () => {
    const [a, b] = [laid(chordNode(1)), laid(chordNode(-1))];
    expect(a.bolts.length).toBe(b.bolts.length);
    const inPlane = (p: Vec3): Vec3 => [-p[0], -p[1], p[2]];
    const by = (image: (p: Vec3) => Vec3) => a.bolts.every((bolt) => b.bolts.some((o) => near(o.position, image(bolt.position))));
    expect(by(mirrored) || by(inPlane), 'each bolt has its mirror, the gusset on either face').toBe(true);
  });

  it('bolts the chord with its bolts together at three diameters, centred on the node', () => {
    const input = laid(chordNode(1));
    const chord = input.bolts.filter((b) => /^c\d/.test(b.id)).map((b) => b.position[0]).sort((x, y) => x - y);
    expect(chord.length).toBeGreaterThanOrEqual(2);
    for (let k = 1; k < chord.length; k++) expect(chord[k]! - chord[k - 1]!).toBeCloseTo(3 * 0.016, 6);
    expect(Math.abs((chord[0]! + chord[chord.length - 1]!) / 2)).toBeLessThan(0.03);
  });
});

describe('the apex of a truss', () => {
  const apex = (): StudyMember[] => [
    placedMember(1, 'Chord 1', 'beam', CHORD, at(180, -11.5)), placedMember(2, 'Chord 2', 'beam', CHORD, at(0, -11.5)),
    placedMember(3, 'Diagonal 1', 'brace', BAR, at(180, -50), true), placedMember(4, 'Diagonal 2', 'brace', BAR, at(0, -50), true),
  ];

  it('joins both chords alike, as the bars, each with its bolts together from the cut', () => {
    const s = study(apex());
    const node = s.connections.find((c) => c.kind === 'trussNode')!;
    if (node.kind !== 'trussNode') throw new Error('no truss node');
    const other = node.members.find((m) => m.id === (node.to === 1 ? 2 : 1))!;
    expect(node.carrierJoin).toEqual(other.join);
    const input = laid(apex());
    const along = (b: { position: Vec3 }) => Math.hypot(b.position[0], b.position[2]);
    const carrier = input.bolts.filter((b) => /^c\d/.test(b.id)).map(along).sort((x, y) => x - y);
    const index = node.members.findIndex((m) => m.id === other.id);
    const mate = input.bolts.filter((b) => new RegExp(`^b${index}\\d`).test(b.id)).map(along).sort((x, y) => x - y);
    expect(mate).toHaveLength(carrier.length);
    for (const [k, d] of carrier.entries()) expect(mate[k]!).toBeCloseTo(d, 3);
    const row = input.bolts.filter((b) => /^c\d/.test(b.id)).sort((x, y) => along(x) - along(y));
    for (let k = 1; k < row.length; k++) expect(Math.hypot(...row[k]!.position.map((v, i) => v - row[k - 1]!.position[i]!))).toBeCloseTo(3 * 0.016, 6);
    expect(carrier[0]!, 'the first bolt stands its edge distance from the cut, no farther').toBeLessThan(0.06);
  });

  it('is laid mirrored: its gusset and every bolt', () => {
    const input = laid(apex());
    for (const bolt of input.bolts) expect(input.bolts.some((o) => near(o.position, mirrored(bolt.position))), `${bolt.id} has its mirror`).toBe(true);
    const g = input.plates!.find((p) => p.id.startsWith('gusset'))!;
    const corners = g.outline.map(([x, y]) => [0, 1, 2].map((k) => g.origin[k]! + x * g.u[k]! + y * g.v[k]!) as Vec3);
    for (const q of corners) expect(corners.some((o) => near(o, mirrored(q))), 'its corners come in mirrored pairs').toBe(true);
  });
});
