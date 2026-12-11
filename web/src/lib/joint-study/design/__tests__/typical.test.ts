import { describe, expect, it } from 'vitest';
import { templateStudy } from '../../scratch';
import { carriedTo, mapConnection, typicalGroups, underAll } from '../typical';
import type { JointStudy } from '../../study';
import type { TrussNodeConnection } from '../../connections';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };

/** The template's truss node as another node of the structure: its members renumbered, its connections listed the other way round and its forces scaled. */
function another(id: number, shift: number, scale: number): JointStudy {
  const s = templateStudy('trussNode', id, `J${id}`, names, 'C1');
  const f = (m: number) => m + shift;
  return {
    ...s,
    members: s.members.map((m) => ({ ...m, id: f(m.id), name: `${m.name}′` })),
    connections: [...s.connections].reverse().map((c) => ({ ...mapConnection(c, f), id: c.id + 10 })),
    cases: s.cases.map((c) => ({ ...c, forces: Object.fromEntries(Object.entries(c.forces).map(([k, v]) => [f(Number(k)), v.map((x) => x * scale)])) as typeof c.forces })),
  };
}

describe('typical joints', () => {
  it('groups the joints that are the same joint, whatever their members are numbered, and keeps a different one apart', () => {
    const a = templateStudy('trussNode', 1, 'J1', names, 'C1'), b = another(2, 100, 2);
    const c = { ...another(3, 200, 1), members: another(3, 200, 1).members.map((m, k) => (k === 0 ? { ...m, profile: 'L 100x100x10', section: { shape: 'angle' as const, h: 0.1, b: 0.1, t: 0.01 } } : m)) };
    const groups = typicalGroups([a, b, c]);
    expect(groups.map((g) => g.studies.map((x) => x.study.id))).toEqual([[1, 2], [3]]);
    expect([...groups[0]!.studies[1]!.members.entries()]).toEqual(a.members.map((m) => [m.id, m.id + 100]));
  });

  it('sizes a group under every combination of every joint in it, each joint\'s forces on the lead\'s members', () => {
    const a = templateStudy('trussNode', 1, 'J1', names, 'C1'), b = another(2, 100, 2);
    const [group] = typicalGroups([a, b]);
    const all = underAll(group!);
    expect(all.cases.map((c) => c.id)).toEqual(['1/c1', '2/c1']);
    for (const [id, f] of Object.entries(all.cases[1]!.forces)) expect(f).toEqual(a.cases[0]!.forces[Number(id)]!.map((x) => x * 2));
  });

  it('carries the sizes found for the lead to each joint, with its own members and its own connection ids', () => {
    const a = templateStudy('trussNode', 1, 'J1', names, 'C1'), b = another(2, 100, 1);
    const [group] = typicalGroups([a, b]);
    const sized = a.connections.map((c) => (c.kind === 'trussNode' ? { ...c, plateT: 16 } : c));
    const carried = carriedTo(sized, group!, group!.studies[1]!);
    const node = carried.find((c): c is TrussNodeConnection => c.kind === 'trussNode')!;
    const own = b.connections.find((c): c is TrussNodeConnection => c.kind === 'trussNode')!;
    expect(node.id).toBe(own.id);
    expect(node.plateT).toBe(16);
    expect(node.to).toBe(own.to);
    expect(node.members.map((m) => m.id)).toEqual(own.members.map((m) => m.id));
  });
});
