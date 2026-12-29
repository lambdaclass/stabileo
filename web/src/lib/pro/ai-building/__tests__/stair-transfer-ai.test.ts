/**
 * A building the AI drafts on a confirmed reading, with a straight stair up a slot in the floor, solved
 * as the Solve button does: every way the stair can end up on its supports puts the same load on the
 * structure, where it acts, and a draft says the stair is on its supports only when its reactions go
 * somewhere. Expected values from the geometry: the floor's 25.2 m² (6 × 5 less the 1.2 × 4 slot), and
 * per metre of the stair's width q·S/2 at its head over its 3.9 m span; its foot, on the ground,
 * takes the other half into the soil.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../../store';
import { historyStore } from '../../../store/history.svelte';
import { runGlobalSolve } from '../../../engine/live-calc';
import { liveCaseId } from '../../../store/use-zones';
import { meshBeforeAnalysis } from '../../../store/physical-plates';
import { draftBuilding } from '../draft';
import { parsePlanBuildingSpec } from '../plan-spec';
import { slabOutlines } from '../../../model/building/slab-outlines';
import { storedCirculations } from '../../../model/building/circulation-on-plan';
import { editCirculationWhy } from '../../../model/building/element-edits';
import { buildingIssues } from '../../../model/building/review';
import { stairEntries } from '../../../store/stairs-pt';
import { stairHypotheses, stairPlates } from '../../../store/stair-link';
import { draftFindings, noteRefused } from '../../../ai/draft-check';
import { checkCurrentModel } from '../../../engine/solve-diagnostics';
import type { Pt } from '../../../plan-reading/types';
import { flight, reading } from './reading-fixture';

const SLOT: Pt[] = [[2.4, 1], [3.6, 1], [3.6, 5], [2.4, 5]];
const STAIR_PATH: Array<[number, number]> = [[3, 4.9], [3, 1.1]];
const FLOOR = 6 * 5 - 1.2 * 4, SPAN = 3.9, WIDTH = 1;

/** The floor's centroid: the 6 × 5 m plate's less the slot's. */
const FLOOR_Y = (30 * 2.5 - 4.8 * 3) / FLOOR;

function house(o: { plates: boolean; headBeam: boolean }) {
  const ring: Array<[number, number]> = [[0, 0], [6, 0], [6, 1], [6, 5], [0, 5], [0, 1]];
  return {
    levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }],
    columns: ring.map((at) => ({ at, b: 0.3, h: 0.3, from: 'PB', to: 'P1' })),
    beams: [...ring.map((from, k) => ({ level: 'P1', from, to: ring[(k + 1) % ring.length], b: 0.2, h: 0.5 })), ...(o.headBeam ? [{ level: 'P1', from: [0, 1], to: [6, 1], b: 0.2, h: 0.5 }] : [])],
    slabs: [{ level: 'P1', outline: [[0, 0], [6, 0], [6, 5], [0, 5]], thickness: 0.15 }],
    stairs: [{ path: STAIR_PATH, width: WIDTH, bottom: 'PB', top: 'P1', plates: o.plates }],
    dead_load: 0, live_load: 7,
  };
}
const slotted = () => reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1', { wellShape: [SLOT], path: STAIR_PATH.map((p) => [p[0], p[1]] as Pt), width: WIDTH, risers: null, landingRun: null })]);

function draft(o: { plates: boolean; headBeam: boolean }) {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  meshBeforeAnalysis.value = true;
  return draftBuilding(parsePlanBuildingSpec(house(o) as never), { reading: slotted() }) as unknown as { refused: string[]; problems: string[] };
}

/** The live case solved: its vertical reactions and the point the load they balance acts at. */
async function live() {
  const r = await runGlobalSolve();
  expect(r.ok, JSON.stringify(r)).toBe(true);
  const res = resultsStore.perCase3D.get(liveCaseId()!)!;
  let fz = 0, mx = 0, my = 0;
  for (const x of res.reactions) {
    const n = modelStore.nodes.get(x.nodeId)!, z = n.z ?? 0;
    fz += x.fz; mx += n.y * x.fz - z * x.fy + x.mx; my += z * x.fx - n.x * x.fz + x.my;
  }
  return { W: fz, x: -my / fz, y: mx / fz };
}

/** What the live case must carry: the floor's 7 kN/m², and the stair's head's 7·S/2 per metre, acting on the line `yHead`. */
function expectLive(got: { W: number; x: number; y: number }, yHead: number) {
  const floor = 7 * FLOOR, head = 7 * SPAN / 2 * WIDTH;
  expect(got.W).toBeCloseTo(floor + head, 6);
  expect(got.x).toBeCloseTo(3, 6);
  expect(got.y).toBeCloseTo((floor * FLOOR_Y + head * yHead) / (floor + head), 6);
}

beforeEach(() => { noteRefused([], []); });

describe('a straight stair up a slot, drafted by the AI on a confirmed reading, solved', () => {
  it('the floor is the 25.2 m² the slot leaves', () => {
    draft({ plates: true, headBeam: true });
    const at = slabOutlines().filter((s) => Math.abs(s.z - 3) < 1e-6);
    const area = (p: Array<{ x: number; y: number }>) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;
    expect(at.reduce((s, o) => s + area(o.pts) - o.holes.reduce((h, l) => h + area(l), 0), 0)).toBeCloseTo(FLOOR, 9);
  });

  it('with plates on the beam at its head: the floor and the stair\'s own plates, all of its 7 kN/m², the designed stair for 7', async () => {
    const made = draft({ plates: true, headBeam: true });
    expect(made.problems).toEqual([]);
    const W = (await live()).W;
    expect(W, 'the whole stair as plates, foot included, through the beam and its own ground nodes').toBeGreaterThan(7 * FLOOR);
    expect(stairEntries()).toHaveLength(1);
    expect(stairEntries()[0]!.live).toBe(7);
    expect(stairHypotheses(stairEntries()[0]!)).toEqual([]);
    expect(stairPlates(stairEntries()[0]!).length).toBeGreaterThan(0);
  });

  it('with plates and no beam at its head: put as loads, the head on a strip of the floor, the draft saying where each end went', async () => {
    const made = draft({ plates: true, headBeam: false });
    expect(made.problems).toEqual([]);
    expect(made.refused).toContainEqual(expect.stringMatching(/stair 1 .*put on its supports as loads.*its foot into the ground, its head on slab/));
    const c = storedCirculations()[0]!.circulation;
    expect(c.asLoads?.live).toBe(7);
    expect(c.asLoads?.ends).toEqual([{ on: 'ground', covered: 0 }, { on: 'slab', slab: expect.any(String) }]);
    expectLive(await live(), 0.9);
  });

  it('as loads from the start with no beam at its head: the same', async () => {
    const made = draft({ plates: false, headBeam: false });
    expect(made.problems).toEqual([]);
    expectLive(await live(), 0.9);
  });

  it('as loads from the start on the beam at its head, carried on to it: its whole span, on the beam\'s line', async () => {
    const made = draft({ plates: false, headBeam: true });
    expect(made.problems).toEqual([]);
    expect(storedCirculations()[0]!.circulation.path.map((p) => p.y)).toEqual([4.9, 1]);
    expectLive(await live(), 1);
  });

  it.each([false, true])('with plates on the beam, then put as loads by hand (7 given again: %s): 7 kept, the same reactions', async (explicit) => {
    draft({ plates: true, headBeam: true });
    const st = storedCirculations()[0]!;
    expect('id' in editCirculationWhy(st.id, { asLoads: true, ...(explicit ? { live: 7 } : {}) }, 1)).toBe(true);
    expect(storedCirculations()[0]!.circulation.asLoads?.live).toBe(7);
    expectLive(await live(), 1);
  });
});

describe('a stair whose head the AI put where nothing carries it', () => {
  it('is no draft done: the draft says which end and what would carry it, the review stops at it, and the findings lead with it', () => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const spec = house({ plates: true, headBeam: true });
    const made = draftBuilding(parsePlanBuildingSpec({ ...spec, stairs: [{ path: [[8, 4.5], [8, 0.5]], width: 1, bottom: 'PB', top: 'P1', plates: true }] } as never)) as unknown as { refused: string[]; problems: string[] };
    expect(made.problems).toEqual([expect.stringMatching(/^stair 1 .*its head on nothing for 100 % of its width.*Draw a beam under its head/)]);
    expect(made.refused.join(' ')).not.toMatch(/on its supports as loads/);
    expect(buildingIssues().filter((i) => i.severity === 'error').map((i) => i.kind)).toContain('circulationLoose');
    noteRefused(made.refused, made.problems);
    const first = draftFindings(true)[0]!;
    expect(first.severity).toBe('error');
    expect(first.text).toMatch(/head on nothing/);
  });

  it('as loads from the start, the draft says the head\'s reaction is on nothing, and so do the review and the diagnostics', () => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const spec = house({ plates: false, headBeam: true });
    const made = draftBuilding(parsePlanBuildingSpec({ ...spec, stairs: [{ path: [[8, 4.5], [8, 0.5]], width: 1, bottom: 'PB', top: 'P1', plates: false }] } as never)) as unknown as { problems: string[] };
    expect(made.problems).toEqual([expect.stringMatching(/^stair 1 .*put as loads, its head on nothing for 100 %/)]);
    expect(buildingIssues().filter((i) => i.kind === 'stairHeadLost').map((i) => i.n)).toEqual([100]);
  });
});

describe('the strip of floor that takes a stair\'s head', () => {
  it('is where a load acts: its corners are no loose nodes in the draft\'s findings', () => {
    draft({ plates: false, headBeam: false });
    expect(checkCurrentModel().filter((d) => d.code === 'MODEL_DISCONNECTED_NODE')).toEqual([]);
  });
});
