/**
 * A truss node whose chord stops at it: the two lengths of the chord meet end to end on the
 * gusset, each fastened to it, and taking the continuity off or back changes the gusset with it.
 */
import { describe, expect, it } from 'vitest';
import { buildJoint } from '../build';
import { templateStudy } from '../scratch';
import { proposeConnections, settleChords } from '../propose';
import type { JointStudy } from '../study';
import type { TrussNodeConnection } from '../connections';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };
const node = () => templateStudy('trussNode', 1, 'J', names, 'C1');
const split = (s: JointStudy): JointStudy => ({ ...s, members: s.members.map((m) => (m.id === 1 || m.id === 2 ? { ...m, alone: true } : m)) });
const gusset = (s: JointStudy) => s.connections.find((c): c is TrussNodeConnection => c.kind === 'trussNode')!;

describe('a chord that stops at a truss node', () => {
  it('is laid as it stands, the member no connection holds left out, rather than refused by the engine', () => {
    const built = buildJoint({ ...split(node()), findLimit: false });
    if (!('input' in built)) throw new Error(built.blockedKey);
    expect(built.left).toEqual([2]);
    expect(built.input.weldOverrides?.every((w) => !`${w.part} ${w.to}`.includes('m2'))).toBe(true);
  });

  it('goes onto the gusset end to end with the chord it meets, fastened as that chord is, once its continuity is taken off', () => {
    const s = split(node());
    const settled = { ...s, connections: settleChords(s.connections, s.members), findLimit: false };
    const c = gusset(settled);
    expect(c.members.map((x) => x.id)).toContain(2);
    expect(c.members.find((x) => x.id === 2)!.join).toEqual(c.carrierJoin);
    const built = buildJoint(settled);
    if (!('input' in built)) throw new Error(built.blockedKey);
    expect(built.left).toEqual([]);
    const onChord = (id: string) => built.geometry.bolts.filter((b) => b.plates.some((p) => p.startsWith(`${id}/`)) && b.plates.some((p) => p.startsWith('gusset'))).length;
    expect(onChord('m1')).toBeGreaterThan(0);
    expect(onChord('m2')).toBeGreaterThan(0);
  });

  it('is proposed so from the start, and let go by the gusset once the chord goes on through again', () => {
    const s = split(node());
    const proposed = proposeConnections(s.members, false);
    expect(proposed.flatMap((c) => (c.kind === 'trussNode' ? c.members.map((x) => x.id) : []))).toContain(2);
    const again = node().members;
    const back = settleChords(proposed, again);
    expect(back.flatMap((c) => (c.kind === 'trussNode' ? c.members.map((x) => x.id) : []))).not.toContain(2);
    expect('input' in buildJoint({ ...node(), connections: back, findLimit: false })).toBe(true);
  });
});
