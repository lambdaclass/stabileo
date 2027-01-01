import { describe, it, expect } from 'vitest';
import { elementFlanges, flangeLbAt, memberFlanges, staysAssumed, steelLengths, steelRuns, type RunModel, type SteelBracing } from '../flange-bracing';
import { memberLengths } from '../unbraced-length';
import { steelMemberLengths } from '../../verification-service';
import { lbAt } from '../../design/other-codes/steel-codes';
import type { MemberContext } from '../../design/other-codes/types';

type El = { id: number; nodeI: number; nodeJ: number; type: string; sectionId: number; materialId: number; bracing?: SteelBracing; unbracedLength?: number };

/**
 * A 12 m rafter in three elements on two columns, with a purlin across it at x = 4 and x = 8.
 * `heavy`: the purlins have the rafter's section. `reverse`: the middle element is drawn backwards.
 */
function rafter(opts: { heavy?: boolean; reverse?: boolean; bracing?: Record<number, SteelBracing> } = {}): RunModel {
  const nodes = new Map<number, { x: number; y: number; z: number }>([
    [1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 0, z: 5 }], [3, { x: 4, y: 0, z: 5 }], [4, { x: 8, y: 0, z: 5 }], [5, { x: 12, y: 0, z: 5 }], [6, { x: 12, y: 0, z: 0 }],
    [7, { x: 4, y: 6, z: 5 }], [8, { x: 8, y: 6, z: 5 }],
  ]);
  const el = (id: number, i: number, j: number, sectionId: number): El => ({ id, nodeI: i, nodeJ: j, type: 'frame', sectionId, materialId: 1, ...(opts.bracing?.[id] ? { bracing: opts.bracing[id] } : {}) });
  const elements = new Map<number, El>([
    [1, el(1, 1, 2, 2)], [2, el(2, 2, 3, 1)], [3, opts.reverse ? el(3, 4, 3, 1) : el(3, 3, 4, 1)], [4, el(4, 4, 5, 1)], [5, el(5, 6, 5, 2)],
    [6, el(6, 3, 7, opts.heavy ? 1 : 3)], [7, el(7, 4, 8, opts.heavy ? 1 : 3)],
  ]);
  const sections = new Map([[1, { a: 53.8e-4 }], [2, { a: 91e-4 }], [3, { a: 10.3e-4 }]]);
  return { nodes, elements, sections, supports: new Map([[1, { nodeId: 1 }], [2, { nodeId: 6 }]]) } as unknown as RunModel;
}

describe('the run of a steel member', () => {
  it('goes on past lighter members framing in, and stops at one as heavy as itself', () => {
    expect(steelRuns(rafter()).get(3)!.ids).toEqual([2, 3, 4]);
    expect(steelRuns(rafter({ heavy: true })).get(3)!.ids).toEqual([3]);
  });

  it('is the same run whichever way its elements are drawn, with the reversed one marked', () => {
    const run = steelRuns(rafter({ reverse: true })).get(2)!;
    expect(run.ids).toEqual([2, 3, 4]);
    expect(run.reversed).toEqual([false, true, false]);
    expect(run.offsets).toEqual([0, 4, 8]);
    expect(run.total).toBeCloseTo(12, 9);
  });

  it('as fabricated, an upright member stops wherever something frames into it', () => {
    const m = rafter();
    (m.nodes as Map<number, { x: number; y: number; z: number }>).set(9, { x: 0, y: 0, z: 2.5 });
    (m.nodes as Map<number, { x: number; y: number; z: number }>).set(10, { x: 0, y: 6, z: 2.5 });
    const els = m.elements as Map<number, El>;
    els.set(1, { ...els.get(1)!, nodeJ: 9 });
    els.set(8, { id: 8, nodeI: 9, nodeJ: 2, type: 'frame', sectionId: 2, materialId: 1 });
    els.set(9, { id: 9, nodeI: 9, nodeJ: 10, type: 'frame', sectionId: 3, materialId: 1 });
    expect(steelRuns(m).get(1)!.ids).toEqual([1, 8]);
    expect(steelRuns(m, { piece: true }).get(1)!.ids).toEqual([1]);
  });
});

describe('each flange of a member', () => {
  it('stated nowhere, is held wherever something frames in, as before', () => {
    const m = rafter();
    const lengths = memberLengths(m);
    const f = memberFlanges(m, lengths);
    for (const id of [2, 3, 4]) {
      expect(f.get(id)!.top).toEqual({ Lb: lengths.get(id)!.Lb, source: 'deduced' });
      expect(f.get(id)!.bottom).toEqual({ Lb: lengths.get(id)!.Lb, source: 'deduced' });
    }
    expect(lengths.get(3)!.Lb).toBeCloseTo(4, 9);
  });

  it('held at the ends only, is free along the whole rafter past the purlins', () => {
    const bottom: SteelBracing = { bottom: [] };
    const f = memberFlanges(rafter({ bracing: { 2: { bottom: [0] }, 3: bottom, 4: { bottom: [4] } } }), memberLengths(rafter()));
    for (const id of [2, 3, 4]) {
      expect(f.get(id)!.bottom.Lb).toBeCloseTo(12, 9);
      expect(f.get(id)!.bottom.source).toBe('declared');
      expect(f.get(id)!.bottom.segments![0]!.window).toBeUndefined();
      expect(f.get(id)!.top.Lb).toBeCloseTo(4, 9);
    }
  });

  const all = (b: SteelBracing) => ({ 2: b, 3: b, 4: b });
  const read = (m: RunModel) => { const f = memberFlanges(m, memberLengths(m)); return [2, 3, 4].map((id) => [+f.get(id)!.bottom.Lb.toFixed(6), f.get(id)!.bottom.source]); };

  it('is not held by a purlin for being heavier than the rafter, unless it is stated there', () => {
    for (const reverse of [false, true]) for (const heavy of [false, true]) {
      expect(read(rafter({ heavy, reverse, bracing: all({ bottom: [] }) }))).toEqual([[12, 'declared'], [12, 'declared'], [12, 'declared']]);
      expect(read(rafter({ heavy, reverse, bracing: all({ bottom: [0, 4] }) }))).toEqual([[4, 'declared'], [4, 'declared'], [4, 'declared']]);
    }
    expect(read(rafter({ heavy: true }))).toEqual([[4, 'deduced'], [4, 'deduced'], [4, 'deduced']]);
  });

  it('is one piece past a heavier purlin where its bracing says so, and ends at one that holds it', () => {
    const piece = (bracing: SteelBracing) => steelRuns(rafter({ heavy: true, bracing: all(bracing) }), { piece: true }).get(3)!.ids;
    expect(piece({ bottom: [], Lx: 12 })).toEqual([2, 3, 4]);
    expect(piece({ top: 'continuous', bottom: [2], Lx: 12 })).toEqual([2, 3, 4]);
    for (const b of [{ bottom: [] }, { bottom: [], Lx: 4 }, { bottom: [0, 4], Lx: 12 }, { bottom: [0, 3.9995], Lx: 12 }, { bottom: 'continuous' as const, Lx: 12 }, { Lx: 12 }]) expect(piece(b), JSON.stringify(b)).toEqual([3]);
  });

  it('is held where a purlin rests on a heavier frame, its points being those between frames', () => {
    const purlin: SteelBracing = { top: 'continuous', bottom: [2], Ly: 2 }, m = rafter({ heavy: true, bracing: all(purlin) });
    expect(read(m)).toEqual([[2, 'declared'], [2, 'declared'], [2, 'declared']]);
    expect(steelRuns(m, { piece: true }).get(3)!.ids).toEqual([3]);
    expect(read(rafter({ heavy: true, bracing: all({ top: [], bottom: [2] }) })), 'the upper flange runs past, the lower one rests').toEqual([[2, 'declared'], [2, 'declared'], [2, 'declared']]);
    const upper = rafter({ heavy: true, bracing: all({ top: [], bottom: [2] }) });
    expect(memberFlanges(upper, memberLengths(upper)).get(3)!.top.Lb).toBeCloseTo(12, 9);
    expect(read(rafter({ heavy: true, bracing: all({ ...purlin, Lx: 12 }) }))).toEqual([[4, 'declared'], [4, 'declared'], [4, 'declared']]);
  });

  it('is held over a column it passes, heavier than itself', () => {
    const m = rafter({ bracing: all({ bottom: [] }) });
    (m.nodes as Map<number, { x: number; y: number; z: number }>).set(7, { x: 4, y: 0, z: 0 });
    (m.elements as Map<number, El>).set(6, { id: 6, nodeI: 7, nodeJ: 3, type: 'frame', sectionId: 2, materialId: 1 });
    expect(read(m)).toEqual([[4, 'declared'], [8, 'declared'], [8, 'declared']]);
  });

  it('held by stays, is held where a member frames in and nowhere else, and says the hold is assumed', () => {
    const stays = { 2: { bottom: 'stays' as const }, 3: { bottom: 'stays' as const }, 4: { bottom: 'stays' as const } };
    for (const reverse of [false, true]) {
      const f = memberFlanges(rafter({ reverse, bracing: stays }), memberLengths(rafter({ reverse })));
      for (const id of [2, 3, 4]) expect(f.get(id)!.bottom).toMatchObject({ Lb: expect.closeTo(4, 9), source: 'assumed' });
      expect(staysAssumed(f.get(3))).toBe(true);
    }
    const one = rafter({ bracing: stays });
    (one.elements as Map<number, unknown>).delete(6);
    expect(memberFlanges(one, memberLengths(one)).get(2)!.bottom).toMatchObject({ Lb: expect.closeTo(8, 9), source: 'assumed' });
    (one.elements as Map<number, unknown>).delete(7);
    const none = memberFlanges(one, memberLengths(one)).get(2)!;
    expect(none.bottom).toMatchObject({ Lb: expect.closeTo(12, 9), source: 'declared' });
    expect(staysAssumed(none)).toBe(false);
    expect(elementFlanges(10, 10, { bottom: 'stays' }).bottom).toMatchObject({ Lb: 10, source: 'declared' });
  });

  it('on stays, is held by the stay and not by the size of the purlin, and stays assumed over a column', () => {
    for (const reverse of [false, true]) for (const heavy of [false, true]) {
      expect(read(rafter({ heavy, reverse, bracing: all({ bottom: 'stays' }) }))).toEqual([[4, 'assumed'], [4, 'assumed'], [4, 'assumed']]);
    }
    expect(read(rafter({ heavy: true, bracing: { 2: { bottom: 'stays' } } }))[0]).toEqual([4, 'assumed']);
    const piece = (bracing: SteelBracing) => steelRuns(rafter({ heavy: true, bracing: all(bracing) }), { piece: true }).get(3)!.ids;
    expect(piece({ bottom: 'stays' })).toEqual([3]);
    expect(piece({ bottom: 'stays', Lx: 12 })).toEqual([2, 3, 4]);
    const m = rafter({ bracing: all({ bottom: 'stays' }) });
    (m.nodes as Map<number, { x: number; y: number; z: number }>).set(7, { x: 4, y: 0, z: 0 });
    (m.elements as Map<number, El>).set(6, { id: 6, nodeI: 7, nodeJ: 3, type: 'frame', sectionId: 2, materialId: 1 });
    expect(read(m)).toEqual([[4, 'declared'], [4, 'assumed'], [4, 'assumed']]);
  });

  it('counts on stays only where one of them bounds its own stretch', () => {
    const points: SteelBracing = { bottom: [0, 4] }, stays: SteelBracing = { bottom: 'stays' };
    expect(read(rafter({ bracing: { 2: stays, 3: stays, 4: points } }))).toEqual([[4, 'assumed'], [4, 'assumed'], [4, 'declared']]);
    expect(read(rafter({ bracing: { 2: stays, 3: points, 4: stays } }))).toEqual([[4, 'declared'], [4, 'declared'], [4, 'declared']]);
    expect(read(rafter({ bracing: { 2: stays, 3: { bottom: [] }, 4: { bottom: [] } } }))).toEqual([[4, 'assumed'], [8, 'assumed'], [8, 'assumed']]);
    expect(read(rafter({ bracing: { 2: stays, 3: { bottom: 'continuous' }, 4: stays } }))).toEqual([[4, 'declared'], [0, 'continuous'], [4, 'declared']]);
  });

  it('held by sheeting along its length has no unbraced length', () => {
    const f = memberFlanges(rafter({ bracing: { 2: { top: 'continuous' }, 3: { top: 'continuous' }, 4: { top: 'continuous' } } }), memberLengths(rafter()));
    expect(f.get(3)!.top).toMatchObject({ Lb: 0, source: 'continuous' });
  });

  it('reads a point from the start node of an element drawn backwards', () => {
    const holds = { 2: { bottom: [] }, 3: { bottom: [1] }, 4: { bottom: [] } };
    const f = memberFlanges(rafter({ reverse: true, bracing: holds }), memberLengths(rafter({ reverse: true })));
    const seg = f.get(3)!.bottom.segments!;
    expect(seg.map((s) => [s.from, s.to, s.Lb].map((x) => +x.toFixed(6)))).toEqual([[0.25, 1, 7], [0, 0.25, 5]]);
    expect(flangeLbAt(f.get(3)!.bottom, 0.25)).toBeCloseTo(7, 9);
    expect(flangeLbAt(f.get(3)!.bottom, 0.1)).toBeCloseTo(5, 9);
  });

  it('gives a stretch on one element the window of its own moment diagram', () => {
    const f = elementFlanges(10, 10, { top: [4] });
    expect(f.top.segments).toEqual([{ from: 0, to: 0.4, Lb: 4, window: { tStart: 0, tEnd: 0.4 } }, { from: 0.4, to: 1, Lb: 6, window: { tStart: 0.4, tEnd: 1 } }]);
    expect(f.bottom).toEqual({ Lb: 10, source: 'deduced' });
  });

  it('feeds the checks a Lb per flange: the top for sagging, the bottom for hogging', () => {
    const m = rafter({ bracing: { 2: { top: 'continuous', bottom: [0] }, 3: { top: 'continuous', bottom: [] }, 4: { top: 'continuous', bottom: [4] } } });
    const len = steelLengths(m).get(3)!;
    const lengths = steelMemberLengths({}, len);
    expect(lengths.Lb).toBe(0);
    expect(lengths.LbNeg).toBeCloseTo(12, 9);
    const ctx = { Lb: 12, flanges: len.flanges } as MemberContext;
    expect(lbAt(ctx, { stationT: 0.5, forces: { my: 30 } } as never)).toBe(0);
    expect(lbAt(ctx, { stationT: 0.5, forces: { my: -30 } } as never)).toBeCloseTo(12, 9);
  });

  it('leaves a member that states nothing exactly as it was read', () => {
    const lengths = steelMemberLengths({}, { L: 6, Lb: 6 });
    expect(lengths).toEqual({ L: 6, Lb: 6 });
  });
});
