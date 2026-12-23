import { describe, expect, it } from 'vitest';
import { fromTemplate, readLibrary, removeTemplate, saveTemplate, toTemplate } from '../library';
import { templateStudy } from '../scratch';
import type { JointStudy } from '../study';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };

class Memory {
  map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
  key() { return null; }
  get length() { return this.map.size; }
}

/** A study as one taken from a model: members numbered as its elements, tied to the model. */
function fromModel(): JointStudy {
  const s = templateStudy('beamColumn', 4, 'N7', names, 'C1');
  const to = (id: number) => id * 10 + 7;
  return {
    ...s,
    source: { nodeId: 7, elementIds: s.members.map((m) => to(m.id)) },
    origin: [3, 2, 6],
    members: s.members.map((m) => ({ ...m, id: to(m.id) })),
    connections: s.connections.map((c) => ({ ...c, member: to(c.member), ...('to' in c && typeof c.to === 'number' ? { to: to(c.to) } : {}) }) as typeof c),
    cases: s.cases.map((c) => ({ ...c, forces: Object.fromEntries(Object.entries(c.forces).map(([id, f]) => [String(to(Number(id))), f])) })),
    operations: [{ kind: 'stiffener', id: 1, member: to(1), at: 145, thickness: 12, sides: 'both', chamfer: 15, weld: null }, { kind: 'opening', id: 2, part: 'endPlate', shape: 'circle', at: [85, 200], size: [30, 30] }],
    gallery: [{ id: 'v1', caption: 'Front', from: [0, -1, 0] }] as never,
  };
}

describe('a joint saved as a template', () => {
  it('numbers its members from one at the origin, with every connection, operation and force after them, and nothing of the model', () => {
    const t = toTemplate(fromModel());
    expect(t.members.map((m) => m.id)).toEqual([1, 2, 3]);
    expect(t.origin).toEqual([0, 0, 0]);
    expect(t.connections.map((c) => [c.member, 'to' in c ? c.to : null])).toEqual([[3, 1]]);
    expect(t.operations).toEqual([{ kind: 'stiffener', id: 1, member: 1, at: 145, thickness: 12, sides: 'both', chamfer: 15, weld: null }, { kind: 'opening', id: 2, part: 'endPlate', shape: 'circle', at: [85, 200], size: [30, 30] }]);
    expect(Object.keys(t.cases[0]!.forces).sort()).toEqual(['1', '3']);
    expect('source' in t || 'gallery' in t).toBe(false);
  });

  it('names the plate of an opening or a trim after its member renumbered, as the layout names it', () => {
    const s = fromModel();
    const t = toTemplate({ ...s, operations: [{ kind: 'trim', id: 3, part: 'gusset~37', from: [0, 0], to: [20, 20], keep: 1 }, { kind: 'opening', id: 4, part: 'endPlate', shape: 'circle', at: [0, 0], size: [10, 10] }] });
    expect(t.operations!.map((o) => ('part' in o ? o.part : null))).toEqual(['gusset~3', 'endPlate']);
  });

  it('starts a study as it was, and is kept, replaced by name, listed newest first and removed', () => {
    const storage = new Memory();
    const first = saveTemplate(fromModel(), 'Extended end plate', storage as unknown as Storage, new Date('2026-12-08T10:00:00Z'));
    const second = saveTemplate(templateStudy('base', 1, 'B', names, 'C1'), 'Base', storage as unknown as Storage, new Date('2026-12-08T11:00:00Z'));
    expect(readLibrary(storage).map((s) => s.name)).toEqual(['Base', 'Extended end plate']);
    const again = saveTemplate(fromModel(), 'Extended end plate', storage as unknown as Storage, new Date('2026-12-08T12:00:00Z'));
    expect(readLibrary(storage).map((s) => s.id)).toEqual([again.id, second.id]);
    const study = fromTemplate(readLibrary(storage)[0]!, 9, 'Copy')!;
    expect(study).toMatchObject({ id: 9, name: 'Copy', source: null });
    expect(study.members.map((m) => m.id)).toEqual([1, 2, 3]);
    expect(study.operations).toHaveLength(2);
    removeTemplate(second.id, storage as unknown as Storage);
    expect(readLibrary(storage).map((s) => s.name)).toEqual(['Extended end plate']);
    expect(first.saved).toBe('2026-12-08T10:00:00.000Z');
  });

  it('reads nothing from a library that is not one', () => {
    const storage = new Memory();
    storage.setItem('stabileo-joint-library', '{"not":"a list"}');
    expect(readLibrary(storage)).toEqual([]);
    storage.setItem('stabileo-joint-library', '[{"id":"x","name":"y","study":{"members":"no"}}, 3]');
    expect(readLibrary(storage)).toEqual([]);
    storage.setItem('stabileo-joint-library', 'not json');
    expect(readLibrary(storage)).toEqual([]);
  });
});
