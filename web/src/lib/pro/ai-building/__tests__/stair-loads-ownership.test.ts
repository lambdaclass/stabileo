/**
 * The loads a stair put as loads places are its own for as long as it lives: the mesh that cuts the
 * beam under them keeps them the stair's, deleting or laying out the stair again takes off exactly
 * those, and an end whose loads are gone (taken off by hand, their beam deleted, never placed by an
 * older version) is said to be, never taken for carried. The house of `stair-transfer-ai`: the floor's
 * 25.2 m² at 7 kN/m² is 176.40 kN, the stair's head on the beam at y = 1 adds 7 × 3.9 / 2 = 13.65 kN
 * per metre of its 1 m width; its foot is on the ground.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { modelStore, resultsStore, uiStore } from '../../../store';
import { historyStore } from '../../../store/history.svelte';
import { runGlobalSolve } from '../../../engine/live-calc';
import { deadCaseId, liveCaseId } from '../../../store/use-zones';
import { meshBeforeAnalysis } from '../../../store/physical-plates';
import { draftBuilding } from '../draft';
import { parsePlanBuildingSpec } from '../plan-spec';
import { deleteCirculation, storedCirculations } from '../../../model/building/circulation-on-plan';
import { editCirculationWhy } from '../../../model/building/element-edits';
import { buildingIssues } from '../../../model/building/review';
import { draftFindings, noteRefused } from '../../../ai/draft-check';
import { checkCurrentModel } from '../../../engine/solve-diagnostics';
import { deserializeProjectOrThrow, serializeProject } from '../../../store/file';
import type { Pt } from '../../../plan-reading/types';
import { flight, reading } from './reading-fixture';

const SLOT: Pt[] = [[2.4, 1], [3.6, 1], [3.6, 5], [2.4, 5]];
const STAIR_PATH: Array<[number, number]> = [[3, 4.9], [3, 1.1]];
const FLOOR = 7 * (6 * 5 - 1.2 * 4), HEAD = 7 * 3.9 / 2;
const LEGACY = join(__dirname, 'fixtures', 'stair-as-loads-b29ec849dc.ded');

function house(o: { headBeam: boolean; live?: number }) {
  const ring: Array<[number, number]> = [[0, 0], [6, 0], [6, 1], [6, 5], [0, 5], [0, 1]];
  return {
    levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }],
    columns: ring.map((at) => ({ at, b: 0.3, h: 0.3, from: 'PB', to: 'P1' })),
    beams: [...ring.map((from, k) => ({ level: 'P1', from, to: ring[(k + 1) % ring.length], b: 0.2, h: 0.5 })), ...(o.headBeam ? [{ level: 'P1', from: [0, 1], to: [6, 1], b: 0.2, h: 0.5 }] : [])],
    slabs: [{ level: 'P1', outline: [[0, 0], [6, 0], [6, 5], [0, 5]], thickness: 0.15 }],
    stairs: [{ path: STAIR_PATH, width: 1, bottom: 'PB', top: 'P1', plates: false }],
    dead_load: 0, live_load: o.live ?? 7,
  };
}
const slotted = () => reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1', { wellShape: [SLOT], path: STAIR_PATH.map((p) => [p[0], p[1]] as Pt), width: 1, risers: null, landingRun: null })]);

function draft(o: { headBeam: boolean; live?: number } = { headBeam: true }) {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  meshBeforeAnalysis.value = true;
  const made = draftBuilding(parsePlanBuildingSpec(house(o) as never), { reading: slotted() }) as unknown as { problems: string[] };
  expect(made.problems).toEqual([]);
  expect(storedCirculations()).toHaveLength(1);
}

/** Each case solved as the Solve button does: the vertical reactions' sum, and the y the load they balance acts at. */
async function solve(): Promise<{ D: number; L: number; yL: number }> {
  const r = await runGlobalSolve();
  expect(r.ok, JSON.stringify(r)).toBe(true);
  const sum = (c: number) => {
    const res = resultsStore.perCase3D.get(c)!;
    let fz = 0, mx = 0;
    for (const x of res.reactions) { const n = modelStore.nodes.get(x.nodeId)!; fz += x.fz; mx += n.y * x.fz - (n.z ?? 0) * x.fy + x.mx; }
    return { fz, y: mx / fz };
  };
  const d = sum(deadCaseId()!), l = sum(liveCaseId()!);
  return { D: d.fz, L: l.fz, yL: l.y };
}

function reopen() {
  const text = serializeProject();
  modelStore.clear();
  deserializeProjectOrThrow(text);
  uiStore.analysisMode = 'pro';
}

const issues = () => buildingIssues().filter((i) => i.kind.startsWith('stair')).map((i) => [i.kind, i.n, i.live]);
const lostDiagnostics = () => checkCurrentModel().filter((d) => d.code === 'MODEL_STAIR_LOAD_LOST').map((d) => d.details);
const stairId = () => storedCirculations()[0]!.id;

/** The dead case of the house with no stair: its frame, slab and the floor's self-weight, as the solver gives it. */
async function deadWithoutStair(): Promise<number> {
  draft();
  expect(deleteCirculation(stairId())).toBe(true);
  return (await solve()).D;
}

beforeEach(() => { noteRefused([], []); });

describe('a stair as loads on the beam at its head, after the first solve has meshed the floor and cut the beam', () => {
  it('deleted, takes off exactly what it put: 176.40 kN live and the dead case of no stair, saved and opened, undone and done again', async () => {
    const D0 = await deadWithoutStair();
    draft();
    const first = await solve();
    expect(first.L).toBeCloseTo(FLOOR + HEAD, 6);
    expect(first.D).toBeGreaterThan(D0 + 1);
    historyStore.clear();
    expect(deleteCirculation(stairId())).toBe(true);
    expect(storedCirculations()).toEqual([]);
    const gone = await solve();
    expect(gone.L).toBeCloseTo(FLOOR, 6);
    expect(gone.D).toBeCloseTo(D0, 6);
    historyStore.undo();
    expect(storedCirculations()).toHaveLength(1);
    expect((await solve()).L).toBeCloseTo(FLOOR + HEAD, 6);
    historyStore.redo();
    expect(storedCirculations()).toEqual([]);
    expect((await solve()).L).toBeCloseTo(FLOOR, 6);
    reopen();
    const reopened = await solve();
    expect(reopened.L).toBeCloseTo(FLOOR, 6);
    expect(reopened.D).toBeCloseTo(D0, 6);
  });

  it('laid out again as it was, puts the same loads, not twice: 190.05 kN, again and again, and where they act', async () => {
    draft();
    const first = await solve();
    for (let k = 0; k < 3; k++) {
      expect('id' in editCirculationWhy(stairId(), {}, 1)).toBe(true);
      const now = await solve();
      expect(now.L).toBeCloseTo(first.L, 6);
      expect(now.D).toBeCloseTo(first.D, 6);
      expect(now.yL).toBeCloseTo(first.yL, 6);
    }
    reopen();
    expect((await solve()).L).toBeCloseTo(FLOOR + HEAD, 6);
    expect(issues()).toEqual([]);
  });

  it('its live load 7 → 0 → 7 → 7, then deleted: each step the live case is the floor and q·S/2, the dead case unchanged, and at the end the house of no stair', async () => {
    const D0 = await deadWithoutStair();
    draft();
    const first = await solve();
    for (const q of [0, 7, 7]) {
      expect('id' in editCirculationWhy(stairId(), { live: q }, 1)).toBe(true);
      expect(storedCirculations()[0]!.circulation.asLoads!.live).toBe(q);
      const now = await solve();
      expect(now.L, `live ${q}`).toBeCloseTo(FLOOR + q * 3.9 / 2, 6);
      expect(now.D, `live ${q}`).toBeCloseTo(first.D, 6);
      expect(issues(), `live ${q}`).toEqual([]);
    }
    expect(deleteCirculation(stairId())).toBe(true);
    const gone = await solve();
    expect(gone.L).toBeCloseTo(FLOOR, 6);
    expect(gone.D).toBeCloseTo(D0, 6);
  });

  it('two stairs and a load of the engineer on the same beam: deleting one leaves the other\'s and the engineer\'s as they were', async () => {
    draft();
    const st = storedCirculations()[0]!.circulation;
    const spec = { ...st, path: [{ x: 1.2, y: 4.9 }, { x: 1.2, y: 1.1 }], kinds: [], riserTarget: 0.175, maxSlope: 0.08 };
    const { placeCirculationAsLoads } = await import('../../../model/building/circulation-on-plan');
    const { layoutCirculation } = await import('../../../model/building/circulation');
    placeCirculationAsLoads(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15, live: 7 });
    const beam = [...modelStore.elements.values()].find((e) => { const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!; return Math.abs(a.y - 1) < 1e-9 && Math.abs(b.y - 1) < 1e-9 && (a.z ?? 0) === 3; })!;
    modelStore.addDistributedLoad3D(beam.id, 0, 0, -2, -2, 0, 1, liveCaseId()!, { frame: 'global' });
    const both = await solve();
    const [mine, other] = storedCirculations();
    expect(deleteCirculation(mine!.id)).toBe(true);
    expect(storedCirculations().map((c) => c.id)).toEqual([other!.id]);
    const after = await solve();
    expect(after.L).toBeCloseTo(both.L - HEAD, 6);
    expect(issues()).toEqual([]);
  });
});

describe('a stair as loads whose transfer is gone, before or after the first mesh', () => {
  it.each(['load', 'beam'] as const)('its head\'s %s taken off: the review, the diagnostics and the draft say the head carries less, after reopening too, and placing its loads again restores 190.05 kN', async (what) => {
    draft();
    const a = storedCirculations()[0]!.circulation.asLoads!;
    const liveLoad = modelStore.loads.find((l) => a.loads.includes(l.data.id) && l.data.caseId === liveCaseId())!;
    if (what === 'load') expect(modelStore.removeLoad(liveLoad.data.id)).toBe(true);
    else modelStore.deleteEntities({ elements: [(liveLoad.data as { elementId: number }).elementId] });
    const solved = await runGlobalSolve();
    if (solved.ok) expect(resultsStore.perCase3D.get(liveCaseId()!)!.reactions.reduce((t, x) => t + x.fz, 0)).toBeCloseTo(FLOOR, 6);
    const share = what === 'load' ? 0 : 0;
    expect(issues()).toEqual([['stairHeadChanged', share, 7]]);
    expect(lostDiagnostics()).toEqual([expect.objectContaining({ end: 'head', carried: '0 %' })]);
    expect(draftFindings(true).filter((f) => f.severity === 'error').length).toBeGreaterThan(0);
    reopen();
    expect(issues()).toEqual([['stairHeadChanged', share, 7]]);
    expect('id' in editCirculationWhy(stairId(), {}, 1)).toBe(true);
    expect(issues()).toEqual([]);
    expect(lostDiagnostics()).toEqual([]);
    expect((await solve()).L).toBeCloseTo(FLOOR + HEAD, 6);
  });

  it('a load of its own doubled by hand: the head carries 200 %, said', () => {
    draft();
    const a = storedCirculations()[0]!.circulation.asLoads!;
    const l = modelStore.loads.find((x) => a.loads.includes(x.data.id) && x.data.caseId === liveCaseId())!.data as { elementId: number; qZI: number; a?: number; b?: number; caseId: number; generatedBy: string };
    modelStore.addDistributedLoad3D(l.elementId, 0, 0, l.qZI, l.qZI, l.a, l.b, l.caseId, { frame: 'global', generatedBy: l.generatedBy });
    expect(issues()).toEqual([['stairHeadChanged', 200, 7]]);
  });
});

describe('a stair as loads from an older version', () => {
  it('placed with no loads at all is said to have none, with the live load it kept (3, not the floor\'s 7), and nothing is put on opening; placing them is the engineer\'s step', async () => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    deserializeProjectOrThrow(readFileSync(LEGACY, 'utf8'));
    uiStore.analysisMode = 'pro';
    meshBeforeAnalysis.value = true;
    const a = storedCirculations()[0]!.circulation.asLoads!;
    expect(a).toMatchObject({ loads: [], live: 3 });
    expect(a.tag).toBeUndefined();
    expect(issues()).toEqual([['stairLoadsUntraced', undefined, 3]]);
    expect(lostDiagnostics()).toEqual([expect.objectContaining({ end: 'head', carried: '0 %' })]);
    expect((await solve()).L, 'opened as it was: the floor alone').toBeCloseTo(FLOOR, 6);
    expect('id' in editCirculationWhy(stairId(), {}, 1)).toBe(true);
    expect(storedCirculations()[0]!.circulation.asLoads!.live).toBe(3);
    expect(issues()).toEqual([]);
    expect((await solve()).L, 'its head now on the floor round the slot, at the 3 kN/m² it kept').toBeCloseTo(FLOOR + 3 * 3.9 / 2, 6);
  });

  it('placed with its loads and then meshed, which cut them: said to be no longer told from others, and not offered to place more, which would double them', async () => {
    draft();
    const id = stairId();
    const g = modelStore.model.groups.get(id)!;
    const c = (g.data as { circulation: { asLoads: Record<string, unknown> } }).circulation;
    const { tag: _t, expected: _e, cases: _c, strips: _s, ...old } = c.asLoads;
    modelStore.setGroupData(id, { ...(g.data as object), circulation: { ...c, asLoads: old } });
    for (const l of modelStore.loads) delete (l.data as { generatedBy?: string }).generatedBy;
    expect(issues()).toEqual([]);
    await solve();
    expect(issues().map((i) => i[0])).toEqual(['stairLoadsMoved']);
  });

  it('placed with its loads, all still in the model, is taken as it is: no warning', async () => {
    draft();
    const id = stairId();
    const g = modelStore.model.groups.get(id)!;
    const c = (g.data as { circulation: { asLoads: Record<string, unknown> } }).circulation;
    const { tag: _t, expected: _e, cases: _c, strips: _s, ...old } = c.asLoads;
    modelStore.setGroupData(id, { ...(g.data as object), circulation: { ...c, asLoads: old } });
    expect(issues()).toEqual([]);
    expect(lostDiagnostics()).toEqual([]);
  });
});

describe('the controls', () => {
  it('a stair given 0 kN/m² carries no live load and is said to carry all it should', async () => {
    draft({ headBeam: true, live: 0 });
    expect('id' in editCirculationWhy(stairId(), { live: 0 }, 1)).toBe(true);
    expect(issues()).toEqual([]);
    expect(lostDiagnostics()).toEqual([]);
  });

  it('its foot on the ground puts nothing on the structure and is no issue; its head on a strip of the floor, deleted, leaves no loose node', async () => {
    draft({ headBeam: false });
    expect(storedCirculations()[0]!.circulation.asLoads!.ends).toEqual([{ on: 'ground', covered: 0 }, { on: 'slab', slab: expect.any(String) }]);
    expect(issues()).toEqual([]);
    expect((await solve()).L).toBeCloseTo(FLOOR + HEAD, 6);
    expect(deleteCirculation(stairId())).toBe(true);
    expect(checkCurrentModel().filter((d) => d.code === 'MODEL_DISCONNECTED_NODE')).toEqual([]);
    expect((await solve()).L).toBeCloseTo(FLOOR, 6);
  });
});
