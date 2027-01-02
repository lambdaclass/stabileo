import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { publishCombinations3D } from '../../store/active-results';
import { insertFragment } from '../../model/edit/transformed-copy';
import { initSolver } from '../../engine/wasm-solver';
import { translation } from '../../model/edit/affine';
import { FrameBuilder } from '../../pro/library/frame-builder';
import { NO_RELEASE } from '../../store/model.svelte';
import { exampleShed } from '../examples-steel';
import { sub } from '../solids';
import { steelClashes } from '../steel/clash';
import { buildSteel } from '../steel/model';
import { seatMembers } from '../../store/member-seats';
import { lieFlat, likeSeat, restBars, towardOf } from '../steel/seat-side';
import type { SteelModel } from '../steel/types';

const RISE = 0.1, WEIGHT = 2, SPAN = 5;
/** Two beams that rise along X, and a purlin from one to the other with a load down along it. */
function roof(): number[] {
  const b = new FrameBuilder(), D = b.loadCase('D', 'D'), before = new Set(modelStore.elements.keys()), z = (x: number) => 4 + x * Math.tan(RISE);
  for (const y of [0, SPAN]) { b.support([0, y, z(0)], 'fixed'); b.support([6, y, z(6)], 'fixed'); b.run([[0, y, z(0)], [3, y, z(3)], [6, y, z(6)]], 'beam'); }
  const purlin = b.member([3, 0, z(3)], [3, SPAN, z(3)], 'purlin');
  b.line(purlin, D, { z: -WEIGHT });
  insertFragment(b.fragment({ beam: 'IPE 300', purlin: 'Pentaka C 200x80x30x2' }), [translation([0, 0, 0])], { withSupports: true, withLoads: true });
  modelStore.refreshCanonicalSections();
  const load = modelStore.loads.at(-1)!.data as { caseId?: number };
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  modelStore.addCombination('1.4D', [{ caseId: load.caseId ?? 1, factor: 1.4 }]);
  const ids = [...modelStore.elements.keys()].filter((id) => !before.has(id)), free = { ...NO_RELEASE, my: true, mz: true };
  modelStore.updateElement(ids[4]!, { releaseI: { ...free }, releaseJ: { ...free } });
  return ids;
}
const seats = (m: SteelModel) => m.joints.filter((j) => j.kind === 'seat');
const solve = () => { const r = modelStore.solveCombinations3D(false, false, true); if (!r || typeof r === 'string') throw new Error(String(r)); publishCombinations3D(r as never); };
const check = (m: SteelModel, k: string) => seats(m)[0]!.checks!.find((c) => c.labelKey.endsWith(k))!;

beforeEach(async () => { await initSolver(); modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; });

describe('saying which side a purlin rests on', () => {
  it('takes it in the calculation to where it was drawn, and one undo takes it back', () => {
    const purlin = roof()[4]!, before = buildSteel(), from = before.bars.get(`s${purlin}`)!, drawn = from.move;
    expect(seats(before).map((j) => [j.state, j.why, lieFlat(j)])).toEqual([['open', 'sideNotStated', true], ['open', 'sideNotStated', true]]);
    restBars(seats(before), before, true);
    const o = modelStore.elements.get(purlin)!.offset!, after = buildSteel(), to = after.bars.get(`s${purlin}`)!;
    expect([o.i!.x, o.i!.y, o.i!.z].map((v, k) => Math.abs(v - drawn[k]!) < 1e-3)).toEqual([true, true, true]);
    expect(Math.hypot(...to.move)).toBe(0);
    expect(Math.hypot(...sub(to.a, [from.a[0] + drawn[0], from.a[1] + drawn[1], from.a[2] + drawn[2]]))).toBeLessThan(1e-3);
    expect(seats(after).some((j) => j.why)).toBe(false);
    historyStore.undo();
    expect(modelStore.elements.get(purlin)!.offset).toBe(undefined);
    expect(seats(buildSteel())[0]!.why).toBe('sideNotStated');
  });
  it('under is the other side of the beam', () => {
    const purlin = roof()[4]!, m = buildSteel();
    restBars(seats(m), m, false);
    expect(modelStore.elements.get(purlin)!.offset!.i!.z).toBeLessThan(-0.24);
  });
  it('a wall is told by its outside, level whatever its bars lean', () => {
    expect(towardOf([0.1, 0, 0.995], true)).toEqual([0, 0, 1]);
    expect(towardOf([0.1, 0, 0.995], false).map((v) => v + 0)).toEqual([0, 0, -1]);
    expect(towardOf([0, -0.99, 0.1], true).map((v) => v + 0)).toEqual([0, -1, 0]);
    expect(towardOf([0, 1, 0], true, false).map((v) => v + 0)).toEqual([0, -1, 0]);
  });
});

describe('the cleat of a seat', () => {
  it('has no ratio until the structure is calculated, and then carries the reaction of the purlin', () => {
    roof();
    const m0 = buildSteel();
    restBars(seats(m0), m0, true);
    expect(seats(buildSteel()).map((j) => [j.state, j.checks])).toEqual([['unread', undefined], ['unread', undefined]]);
    solve();
    const m = buildSteel(), R = (1.4 * WEIGHT * SPAN) / 2, N = R * Math.cos(RISE);
    expect(check(m, 'boltShear').demand).toBeCloseTo(N / 2, 2);
    expect(check(m, 'webBearing').demand).toBeCloseTo(N / 2, 2);
    for (const j of seats(m)) expect(j.parts.filter((p) => p.kind === 'cleat').length).toBe(1);
  });
});

describe('the example shed', () => {
  it('comes with its purlins on the rafters, every seat drawn and checked, and nothing in the same place', async () => {
    await exampleShed((k) => k); solve();
    const m = buildSteel();
    expect([...new Set(seats(m).map((j) => `${j.state} ${j.why ?? ''}${j.reason ?? ''}`))]).toEqual(['holds ']);
    expect(seats(m).length).toBe(119);
    expect(Math.max(...seats(m).map((j) => j.ratio!))).toBeGreaterThan(0.2);
    expect(steelClashes(m)).toEqual([]);
    expect(likeSeat(seats(m)[0]!, m).length).toBe(119);
  });
  it('lifts the purlins over the plates of the knees and the ridge, and says by how much', async () => {
    await exampleShed((k) => k);
    const m = buildSteel(), high = seats(m).filter((j) => j.above);
    expect([high.length > 0, high.length < 119 / 2, high.every((j) => j.above! > 0.01 && j.above! < 0.08)]).toEqual([true, true, true]);
  });
  it('asks when nobody said it, and can be told the other side afterwards', async () => {
    await exampleShed((k) => k);
    seatMembers([...modelStore.elements.values()].filter((e) => e.seat).map((e) => e.id), null);
    const m = buildSteel();
    expect([...new Set(seats(m).map((j) => `${j.state} ${j.why}`))]).toEqual(['open sideNotStated']);
    restBars(seats(m), m, true);
    expect(seats(buildSteel()).every((j) => j.out && !j.why)).toBe(true);
    restBars(seats(buildSteel()), buildSteel(), false);
    expect(seats(buildSteel()).some((j) => j.out)).toBe(false);
  });
});
