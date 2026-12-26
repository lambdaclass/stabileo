import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import '../../../../store/index';
import { footprintOf } from '../../../flow/footprint';
import { snapshotErrors } from '../../../flow/snapshot-checks';
import { applyChanges } from '../apply';
import { pickMembers, readWhere } from '../select';
import { entries, loadsOf } from '../snap';

type Row = Record<string, unknown>;
const PROFILES = ['IPE 200', 'IPE 300', 'IPE 400', 'HEB 200', 'HEA 240'];

/** A frame of so many bays and storeys, its beams loaded. */
function frame(bays: number, storeys: number, span: number, height: number) {
  const id = (i: number, k: number) => k * (bays + 1) + i + 1;
  const nodes = [], elements: Array<[number, Row]> = [], loads = [];
  for (let k = 0; k <= storeys; k++) for (let i = 0; i <= bays; i++) nodes.push([id(i, k), { id: id(i, k), x: i * span, y: 0, z: k * height }]);
  const bar = (a: number, b: number) => { const e = elements.length + 1; elements.push([e, { id: e, type: 'frame', nodeI: a, nodeJ: b, materialId: 1, sectionId: 1 }]); return e; };
  for (let k = 1; k <= storeys; k++) {
    for (let i = 0; i <= bays; i++) bar(id(i, k - 1), id(i, k));
    for (let i = 0; i < bays; i++) loads.push({ type: 'distributed3d', data: { id: loads.length + 1, elementId: bar(id(i, k), id(i + 1, k)), qYI: 0, qYJ: 0, qZI: -10, qZJ: -10, caseId: 1 } });
  }
  return {
    analysisMode: '3d', nodes, elements, loads,
    materials: [[1, { id: 1, name: 'Steel A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }]],
    sections: [[1, { id: 1, name: 'IPE 300', a: 0.00538, iy: 0.0000836, iz: 0.00000604, j: 0.0000002, h: 0.3, b: 0.15 }]],
    supports: Array.from({ length: bays + 1 }, (_, i) => [i + 1, { id: i + 1, nodeId: id(i, 0), type: 'fixed3d' }]),
    loadCases: [{ id: 1, type: 'D', name: 'Dead' }], combinations: [],
  };
}

const model = fc.record({ bays: fc.integer({ min: 1, max: 4 }), storeys: fc.integer({ min: 1, max: 4 }), span: fc.constantFrom(4, 6.5), height: fc.constantFrom(3, 3.75) });
const range = (max: number) => fc.tuple(fc.integer({ min: 0, max }), fc.integer({ min: 0, max })).map(([a, b]) => [Math.min(a, b), Math.max(a, b)]);
const where = fc.record({ orientation: fc.constantFrom('vertical', 'horizontal'), x: range(26), z: range(15) }, { requiredKeys: [] });
const change = fc.oneof(
  where.chain((w) => fc.constantFrom(...PROFILES).map((section) => ({ do: 'set', what: 'member', where: w, data: { section } }))),
  where.map((w) => ({ do: 'remove', what: 'member', where: w })),
);

const byId = (s: Row, key: string) => new Map(entries(s, key));
const same = (a: unknown, b: unknown) => expect(a).toEqual(b);

describe('an edit touches what it picks and nothing else, on any frame and any selection', () => {
  it('bars, their ends, sections, materials, supports and loads outside the selection are the same objects as before', () => {
    fc.assert(fc.property(model, change, (m, c) => {
      const before = frame(m.bays, m.storeys, m.span, m.height) as never as Row;
      const picked = new Set(pickMembers(before as never, readWhere(c.where, 'where'), true));
      if (!picked.size) { expect(() => applyChanges(before as never, [c])).toThrow(/matches no member/); return; }
      if (picked.size === entries(before as never, 'elements').length && c.do === 'remove') return;
      const copy = structuredClone(before);
      const { snapshot } = applyChanges(before as never, [c]);
      same(before, copy);
      const was = { e: byId(before, 'elements'), n: byId(before, 'nodes'), s: byId(before, 'sections'), m: byId(before, 'materials') };
      const now = { e: byId(snapshot, 'elements'), n: byId(snapshot, 'nodes'), s: byId(snapshot, 'sections'), m: byId(snapshot, 'materials') };
      for (const [id, e] of was.e) {
        if (picked.has(id)) continue;
        same(now.e.get(id), e);
        for (const n of [e.nodeI, e.nodeJ] as number[]) same(now.n.get(n), was.n.get(n));
        same(now.s.get(e.sectionId as number), was.s.get(e.sectionId as number));
        same(now.m.get(e.materialId as number), was.m.get(e.materialId as number));
      }
      const mark = footprintOf(before as never, snapshot);
      const kept = loadsOf(before as never).filter((l) => c.do !== 'remove' || !picked.has(l.data.elementId as number));
      same(loadsOf(snapshot), kept);
      if (c.do === 'remove') expect(mark).toMatchObject({ added: 0, changed: 0, removed: picked.size, same: was.e.size - picked.size });
      else expect(mark).toMatchObject({ added: 0, removed: 0, same: was.e.size - mark.changed });
      expect(mark.touched.every((id) => picked.has(id))).toBe(true);
      const used = new Set(entries(snapshot, 'elements').flatMap(([, e]) => [e.nodeI, e.nodeJ]));
      expect(entries(snapshot, 'nodes').every(([id]) => used.has(id))).toBe(true);
      if (c.do === 'set') expect(snapshotErrors(snapshot)).toEqual([]);
    }), { numRuns: 300 });
  });

  it('several changes at once touch the union of what each picks', () => {
    fc.assert(fc.property(model, fc.array(change.filter((c) => c.do === 'set'), { minLength: 2, maxLength: 5 }), (m, list) => {
      const before = frame(m.bays, m.storeys, m.span, m.height) as never as Row;
      const picks = list.map((c) => pickMembers(before as never, readWhere(c.where, 'where'), true));
      if (picks.some((p) => !p.length)) return;
      const union = new Set(picks.flat());
      const { snapshot } = applyChanges(before as never, list);
      const mark = footprintOf(before as never, snapshot);
      expect(mark.touched.every((id) => union.has(id))).toBe(true);
      expect([mark.added, mark.removed]).toEqual([0, 0]);
      const last = new Map<number, string>();
      list.forEach((c, k) => { for (const id of picks[k]!) last.set(id, (c as { data: { section: string } }).data.section); });
      const now = byId(snapshot, 'elements'), sections = byId(snapshot, 'sections');
      for (const [id, name] of last) expect(sections.get(now.get(id)!.sectionId as number)!.name).toBe(name);
    }), { numRuns: 200 });
  });
});
