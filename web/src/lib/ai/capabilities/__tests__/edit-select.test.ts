import { applyAddMembers } from '../edit-select';
import { describe, expect, it } from 'vitest';
import { outcomeFromToolCall } from '../build-model';
import { modelSummary, idRanges } from '../model-summary';
import { matchMembers } from '../edit-select';
import '../../../store/index';

const PORTALS = (() => {
  const nodes: unknown[] = [], elements: unknown[] = [], supports: unknown[] = [];
  let n = 0, e = 0;
  for (let k = 0; k < 4; k++) {
    const y = 6 * k;
    const a = ++n, b = ++n, c = ++n, d = ++n;
    nodes.push({ id: a, x: 0, y, z: 0 }, { id: b, x: 0, y, z: 6 }, { id: c, x: 10, y, z: 6 }, { id: d, x: 10, y, z: 0 });
    elements.push({ id: ++e, type: 'frame', nodeI: a, nodeJ: b, sectionId: 2, materialId: 1 }, { id: ++e, type: 'frame', nodeI: b, nodeJ: c, sectionId: 1, materialId: 1 }, { id: ++e, type: 'frame', nodeI: d, nodeJ: c, sectionId: 2, materialId: 1 });
    supports.push({ id: supports.length + 1, nodeId: a, type: 'fixed3d' }, { id: supports.length + 2, nodeId: d, type: 'fixed3d' });
  }
  return {
    analysisMode: '3d', nodes, elements, supports,
    materials: [{ id: 1, name: 'Steel A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }],
    sections: [{ id: 1, name: 'IPE 300', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6 }, { id: 2, name: 'HEB 200', a: 0.00781, iy: 5.696e-5, iz: 2.003e-5 }],
    interpretation: 'Four portals.',
  };
})();

function model() {
  const o = outcomeFromToolCall('create_model', PORTALS, undefined, true);
  if (o?.kind !== 'snapshot') throw new Error('no model');
  return o.snapshot;
}
const edit = (input: Record<string, unknown>, current = model()) => {
  const o = outcomeFromToolCall('edit_model', { interpretation: 'x', ...input }, current, true);
  if (o?.kind !== 'snapshot') throw new Error('no edit');
  return o.snapshot as Record<string, Array<[number, Record<string, unknown>]>>;
};

describe('edits that name members by what they are', () => {
  it('pick members by section, orientation and a box, and change or remove them', () => {
    const m = model();
    expect(matchMembers(m as never, { section: 'HEB 200', orientation: 'vertical' })).toHaveLength(8);
    expect(matchMembers(m as never, { orientation: 'horizontal', y: [0, 6] })).toHaveLength(2);
    const s = edit({ members_where: [{ where: { orientation: 'horizontal' }, section: 'IPE 400' }] });
    const ipe400 = s.sections.find(([, d]) => d.name === 'IPE 400')!;
    expect(ipe400[1].a).toBeGreaterThan(0.008);
    expect(s.elements.filter(([, e]) => e.sectionId === ipe400[0])).toHaveLength(4);
    const r = edit({ members_where: [{ where: { orientation: 'horizontal', y: [17, 19] }, remove: true }] });
    expect(r.elements).toHaveLength(11);
  });

  it('say so when a filter matches nothing, rather than doing nothing', () => {
    expect(() => edit({ members_where: [{ where: { section: 'HEB 999' }, remove: true }] })).toThrow(/matched no member/);
  });

  it('add members by their ends: onto nodes there, or cutting the member an end falls on', () => {
    const s = edit({ add_members: [
      { from: [0, 0, 6], to: [0, 6, 6], section: 'IPE 200' },
      { from: [5, 0, 6], to: [5, 6, 6], section: 'IPE 200' },
    ] });
    expect(s.elements).toHaveLength(12 + 2 + 2);
    expect(s.nodes).toHaveLength(16 + 2);
    const midNodes = s.nodes.filter(([, d]) => d.x === 5 && d.z === 6).map(([id]) => id);
    for (const id of midNodes) expect(s.elements.filter(([, e]) => e.nodeI === id || e.nodeJ === id)).toHaveLength(3);
  });

  it('a member that would hang in the air is refused', () => {
    expect(() => edit({ add_members: [{ from: [3, 2, 9], to: [4, 2, 9], section: 'IPE 200' }] })).toThrow(/joined to no support/);
  });
});

describe('a model too large to send', () => {
  it('is summed up with its levels, column lines and sections, and told how to edit without ids', () => {
    const text = modelSummary(model() as never);
    expect(text).toContain('16 nodes, 12 members');
    expect(text).toContain('Levels (z with nodes): 0, 6');
    expect(text).toContain('HEB 200: 8 members (8 vertical, 0 horizontal, 0 inclined)');
    expect(text).toContain('members_where');
    expect(idRanges([1, 2, 3, 7, 9, 10])).toBe('1-3, 7, 9-10');
  });
});

describe('a sloping load on a member a new one cuts', () => {
  const cut = (load: Record<string, unknown>) => {
    const snap = {
      nodes: [[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 6, y: 0 }], [3, { id: 3, x: 2, y: 3 }]],
      elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }]],
      sections: [[1, { id: 1, name: 'IPE 200' }]], materials: [[1, { id: 1 }]], supports: [], loads: [load],
    };
    applyAddMembers(snap as never, [{ from: [2, 3], to: [2, 0], section: 'IPE 200' }] as never, false);
    return snap.loads.map((l) => l.data as Record<string, number>);
  };

  it('goes on along both pieces as one line', () => {
    const [a, b] = cut({ type: 'distributed', data: { id: 1, elementId: 1, qI: 0, qJ: 12 } });
    expect([a!.elementId, a!.qI, a!.qJ]).toEqual([1, 0, 4]);
    expect([b!.elementId, b!.qI, b!.qJ]).toEqual([2, 4, 12]);
    expect(((a!.qI! + a!.qJ!) / 2) * 2 + ((b!.qI! + b!.qJ!) / 2) * 4).toBeCloseTo(36, 9);
  });

  it('in space does so on each axis', () => {
    const [a, b] = cut({ type: 'distributed3d', data: { id: 1, elementId: 1, qYI: 3, qYJ: 3, qZI: -6, qZJ: 0, frame: 'global' } });
    expect(a).toMatchObject({ qYI: 3, qYJ: 3, qZI: -6, qZJ: -4, frame: 'global' });
    expect(b).toMatchObject({ qYI: 3, qYJ: 3, qZI: -4, qZJ: 0, frame: 'global' });
  });
});
