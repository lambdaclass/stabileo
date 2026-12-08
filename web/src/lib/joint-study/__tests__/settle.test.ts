/**
 * A proposal made to build: a connection that keeps the joint from building is made another way,
 * welded before it changes kind, and only a brace's connection is ever left out.
 */
import { describe, expect, it } from 'vitest';
import { settle, weldedInstead } from '../settle';
import { bolts, defaultConnection, type Connection } from '../connections';
import type { JointStudy, StudyMember } from '../study';

const member = (id: number, kind: StudyMember['kind'], pinned = false): StudyMember =>
  ({ id, name: `E${id}`, kind, profile: 'IPE 300', section: { shape: 'i', h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 }, fy: 240, fu: 370, axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], end: 'start', ...(pinned ? { pinned } : {}) });
const study = (connections: Connection[]): JointStudy => ({
  id: 1, name: 'J', source: null, origin: [0, 0, 0], members: [member(1, 'column'), member(2, 'beam'), member(3, 'brace', true)], connections,
  cases: [], plate: { fy: 240, fu: 370 }, weldFexx: 480, quality: 'fast', findLimit: false,
});

describe('a proposal made to build', () => {
  it('is kept as it is when it builds', () => {
    const s = study([defaultConnection('endPlate', 1, 2, 1)]);
    expect(settle(s, () => true).study).toBe(s);
  });

  it('welds a connection before it makes it another kind', () => {
    const s = study([defaultConnection('endPlate', 1, 2, 1)]);
    const out = settle(s, (x) => x.connections.every((c) => c.kind !== 'endPlate' || c.join.by === 'weld')).study;
    expect(out.connections[0]).toMatchObject({ kind: 'endPlate', join: { by: 'weld' } });
    const other = settle(s, (x) => x.connections.every((c) => c.kind === 'cleat')).study;
    expect(other.connections[0]!.kind).toBe('cleat');
  });

  it('leaves out only the connection of a brace, never that of a member that carries', () => {
    const s = study([defaultConnection('endPlate', 1, 2, 1), defaultConnection('gusset', 2, 3, 1)]);
    const out = settle(s, (x) => x.connections.length === 1);
    expect(out.left).toEqual([3]);
    const none = settle(study([defaultConnection('endPlate', 1, 2, 1)]), () => false);
    expect(none.left).toEqual([]);
    expect(none.study.connections).toHaveLength(1);
  });

  it('welds every bolted seam of a connection', () => {
    const node = { ...defaultConnection('trussNode', 1, 3, 1), carrierJoin: bolts(16, 2) } as Connection;
    const w = weldedInstead(node);
    expect(w.kind === 'trussNode' && [...w.members.map((m) => m.join.by), w.carrierJoin.by]).toEqual(['weld', 'weld']);
  });
});
