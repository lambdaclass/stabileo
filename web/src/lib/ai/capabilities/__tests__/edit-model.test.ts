import { describe, it, expect } from 'vitest';
import { outcomeFromToolCall } from '../build-model';
import { idRanges, modelSummary } from '../model-summary';
import '../../../store/index';

type Rows = Array<[number, Record<string, unknown>]>;
type Snap = Record<'nodes' | 'elements' | 'sections' | 'materials' | 'supports', Rows> & { loads: Array<{ type: string; data: Record<string, unknown> }>; nextId: Record<string, number> };

const PORTALS = (() => {
  const nodes: unknown[] = [], elements: unknown[] = [], supports: unknown[] = [], loads: unknown[] = [];
  for (let k = 0; k < 4; k++) {
    const y = 6 * k, n = 4 * k, e = 3 * k;
    nodes.push({ id: n + 1, x: 0, y, z: 0 }, { id: n + 2, x: 0, y, z: 6 }, { id: n + 3, x: 10, y, z: 6 }, { id: n + 4, x: 10, y, z: 0 });
    elements.push(
      { id: e + 1, type: 'frame', nodeI: n + 1, nodeJ: n + 2, sectionId: 2, materialId: 1 },
      { id: e + 2, type: 'frame', nodeI: n + 2, nodeJ: n + 3, sectionId: 1, materialId: 1 },
      { id: e + 3, type: 'frame', nodeI: n + 4, nodeJ: n + 3, sectionId: 2, materialId: 1 },
    );
    supports.push({ id: 2 * k + 1, nodeId: n + 1, type: 'fixed3d' }, { id: 2 * k + 2, nodeId: n + 4, type: 'fixed3d' });
    loads.push({ type: 'distributed3d', data: { id: k + 1, elementId: e + 2, qYI: 0, qYJ: 0, qZI: 0, qZJ: -10 } });
  }
  return {
    analysisMode: '3d', nodes, elements, supports, loads,
    materials: [{ id: 1, name: 'Steel A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }],
    sections: [{ id: 1, name: 'IPE 300', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6 }, { id: 2, name: 'HEB 200', a: 0.00781, iy: 5.696e-5, iz: 2.003e-5 }],
    interpretation: 'Four portals.',
  };
})();

function model(): Snap {
  const o = outcomeFromToolCall('create_model', structuredClone(PORTALS), undefined, true);
  if (o?.kind !== 'snapshot') throw new Error('no model');
  return o.snapshot as unknown as Snap;
}
function run(changes: unknown[], current = model()) {
  const o = outcomeFromToolCall('edit_model', { interpretation: 'x', changes }, current as never, true);
  if (o?.kind !== 'snapshot') throw new Error('no edit');
  return { s: o.snapshot as unknown as Snap, summary: o.changeSummary };
}
const edit = (changes: unknown[], current?: Snap) => run(changes, current).s;
const ids = (rows: Rows) => rows.map(([id]) => id);
const row = (rows: Rows, id: unknown) => rows.find(([k]) => k === id)![1];
const sectionNamed = (s: Snap, name: string) => s.sections.find(([, d]) => d.name === name)![0];

describe('a change to part of a model', () => {
  it('adds a member by its ends and leaves everything else as it was', () => {
    const before = model();
    const { s, summary } = run([{ do: 'add', what: 'member', data: { from: [0, 0, 6], to: [0, 6, 6], section: 'IPE 200' } }], before);
    expect(s.elements.slice(0, 12)).toEqual(before.elements);
    for (const k of ['nodes', 'supports', 'loads', 'materials'] as const) expect(s[k]).toEqual(before[k]);
    expect(row(s.elements, 13)).toMatchObject({ nodeI: 2, nodeJ: 6, type: 'frame', materialId: 1, sectionId: 3 });
    expect(row(s.sections, 3)).toMatchObject({ name: 'IPE 200', shape: 'I', h: 0.2 });
    expect(s.nextId).toMatchObject({ element: 14, section: 4 });
    expect(summary).toBe('Members +1 · Sections +1');
  });

  it('cuts the member an end falls on and shares its load out along the two pieces', () => {
    const s = edit([{ do: 'add', what: 'member', data: { from: [2.5, 0, 6], to: [2.5, 6, 6], section: 'IPE 300' } }]);
    expect(s.elements).toHaveLength(12 + 1 + 2);
    const [near, far] = s.loads.filter((l) => row(s.elements, l.data.elementId).nodeI === 2 || row(s.elements, l.data.elementId).nodeJ === 3).map((l) => l.data);
    expect([near!.qZI, near!.qZJ]).toEqual([0, -2.5]);
    expect([far!.qZI, far!.qZJ]).toEqual([-2.5, -10]);
  });

  it('picks members by what they are, and says so when nothing matches', () => {
    const s = edit([{ do: 'set', what: 'member', where: { orientation: 'horizontal' }, data: { section: 'IPE 400' } }]);
    expect(s.elements.filter(([, e]) => e.sectionId === sectionNamed(s, 'IPE 400'))).toHaveLength(4);
    expect(edit([{ do: 'remove', what: 'member', where: { orientation: 'horizontal', y: [17, 19] } }]).elements).toHaveLength(11);
    expect(edit([{ do: 'set', what: 'member', where: { part: 'column', y: [0, 6] }, data: { section: 'HEB 240' } }]).elements.filter(([, e]) => e.sectionId === 3)).toHaveLength(4);
    expect(() => edit([{ do: 'remove', what: 'member', where: { section: 'HEB 999' } }])).toThrow(/matches no member.*The model's sections: IPE 300, HEB 200/);
  });

  it('picks every member of a section the model holds more than once by the same name', () => {
    const m = model();
    m.sections.push([5, { ...row(m.sections, 2), id: 5 }]);
    row(m.elements, 1).sectionId = 5;
    expect(edit([{ do: 'set', what: 'member', where: { section: 'HEB 200' }, data: { section: 'HEB 260' } }], m).elements.filter(([, e]) => e.sectionId === 6)).toHaveLength(8);
  });

  it('refuses what would hang in the air', () => {
    expect(() => edit([{ do: 'add', what: 'member', data: { from: [3, 2, 9], to: [4, 2, 9], section: 'IPE 200' } }])).toThrow(/joined to no support/);
    expect(() => edit([{ do: 'add', what: 'node', data: { x: 3, y: 2, z: 9 } }])).toThrow(/new and join nothing/);
  });

  it('takes out with a node what stood on it, and with a member its loads and the nodes only it held', () => {
    const s = edit([{ do: 'remove', what: 'node', where: { ids: [4] } }]);
    expect(ids(s.nodes)).not.toContain(4);
    expect(ids(s.elements)).not.toContain(3);
    expect(ids(s.supports)).not.toContain(2);
    const t = edit([{ do: 'remove', what: 'member', where: { y: [18, 18] } }]);
    expect(t.nodes).toHaveLength(12);
    expect(t.supports).toHaveLength(6);
    expect(t.loads).toHaveLength(3);
  });

  it('moves nodes, by coordinate or by a step', () => {
    expect(row(edit([{ do: 'set', what: 'node', where: { ids: [2] }, data: { z: 7 } }]).nodes, 2)).toMatchObject({ x: 0, y: 0, z: 7 });
    const up = edit([{ do: 'set', what: 'node', where: { z: [6, 6] }, data: { move: [0, 0, 1.5] } }]);
    expect(up.nodes.filter(([, d]) => d.z === 7.5)).toHaveLength(8);
    expect(() => edit([{ do: 'set', what: 'node', where: { z: [6, 6] }, data: { x: 0, y: 0, z: 0 } }])).toThrow(/on one point/);
  });

  it('gives every member another material and keeps the rest', () => {
    const before = model(), s = edit([{ do: 'set', what: 'member', where: {}, data: { material: 'F-36' } }], before);
    const f36 = s.materials.find(([, m]) => m.fy === 355 || m.name === 'F-36')!;
    expect(f36[1]).toMatchObject({ gradeId: 'iram-f36' });
    expect(s.elements.map(([, e]) => e.materialId)).toEqual(Array(12).fill(f36[0]));
    expect(s.elements.map(([, { materialId: _, ...e }]) => e)).toEqual(before.elements.map(([, { materialId: _, ...e }]) => e));
    for (const k of ['nodes', 'sections', 'supports', 'loads'] as const) expect(s[k]).toEqual(before[k]);
  });

  it('gives a member moved from an angle to an I its welded ends as the I is welded, so the checks can read them', () => {
    const m = model(), leg = { kind: 'welded', connected: 'legH', weld: 'longitudinal', lengthMm: 100 };
    m.sections.push([5, { id: 5, name: 'L 50x50x5', a: 4.8e-4, iy: 1.1e-7, iz: 1.1e-7, h: 0.05, b: 0.05, shape: 'L' }]);
    Object.assign(row(m.elements, 2), { sectionId: 5, tensionConnection: { i: leg, j: leg }, angleCompression: { endCondition: 'e5aLong' } });
    const s = edit([{ do: 'set', what: 'member', where: { ids: [2] }, data: { section: 'HEB 160' } }], m), e = row(s.elements, 2), end = { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' };
    expect(e.tensionConnection).toEqual({ i: end, j: end });
    expect(e.angleCompression).toBeUndefined();
  });

  it('is not offered without a model to change, and refuses an edit that changes nothing', () => {
    expect(() => outcomeFromToolCall('edit_model', { interpretation: 'x', changes: [{ do: 'remove', what: 'node', where: { ids: [1] } }] }, undefined, true)).toThrow();
    expect(() => edit([])).toThrow(/needs changes/);
  });

  it('names what it takes to a request it cannot read', () => {
    expect(() => edit([{ do: 'add', what: 'beam', data: {} }])).toThrow(/what must be one of node, member/);
    expect(() => edit([{ do: 'set', what: 'link', where: {}, data: {} }])).toThrow(/do must be one of add, remove for a link/);
    expect(() => edit([{ do: 'set', what: 'member', where: { sections: 'x' }, data: {} }])).toThrow(/where has no sections; it takes ids, name, section/);
    expect(() => edit([{ do: 'set', what: 'member', where: {}, data: { colour: 'red' } }])).toThrow(/has no colour; it takes name, type, node_i/);
    expect(() => edit([{ do: 'set', what: 'member', where: {}, data: { reinforcement: {} } }])).toThrow(/is not written here: use_app design_concrete/);
    expect(() => edit([{ do: 'remove', what: 'member' }])).toThrow(/needs where/);
  });

  it('reads the parts some models write as text', () => {
    expect(edit([{ do: 'remove', what: 'member', where: '{"y": [18, 18]}' }]).elements).toHaveLength(9);
  });
});

describe('a model too large to send', () => {
  it('is summed up with its levels, column lines and sections, and told how to edit without ids', () => {
    const text = modelSummary(model() as never);
    expect(text).toContain('16 nodes, 12 members');
    expect(text).toContain('Levels (z with nodes): 0, 6');
    expect(text).toContain('HEB 200: 8 members (8 vertical, 0 horizontal, 0 inclined)');
    expect(text).toContain('Columns: 8 members, none latticed');
    expect(idRanges([1, 2, 3, 7, 9, 10])).toBe('1-3, 7, 9-10');
  });
});
