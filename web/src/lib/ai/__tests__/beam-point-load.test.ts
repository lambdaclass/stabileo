import { beforeEach, describe, expect, it } from 'vitest';
import '../../store/index';
import { modelStore } from '../../store/model.svelte';
import { historyStore, type ModelSnapshot } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { setLocale } from '../../i18n';
import { computeDiagramValueAt } from '../../engine/diagrams';
import { DRAW_PLANES, to2D, to3D, type DrawPlane } from '../../geometry/plane-projection';
import { buildSystemPrompt, outcomeFromToolCall } from '../capabilities/build-model';
import { toolDefinitions } from '../capabilities/registry';
import { normalizeSnapshotReleases } from '../build-model';
import { draftFindings } from '../draft-check';
import { heldLoadFindings } from '../draft-held-loads';
import { checkedLoad, interpretedLoad, solvedLoad } from '../interpreted-load';

/**
 * A point load of a new beam, from the tool to the engine, against statics worked by hand. The
 * reactions are checked one by one with the place and the size of the largest moment: 10 kN on a
 * 6 m beam sums 10 kN wherever it stands, and only the split between the supports and the bending
 * tell midspan from a quarter point or from a support.
 */

type Input = Record<string, unknown>;

function empty(plane: DrawPlane = 'xy'): void {
  uiStore.analysisMode = '2d';
  uiStore.analysisPlane2D = plane;
  uiStore.includeSelfWeight = false;
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
}

function drafted(name: string, input: Input): { snapshot: Record<string, unknown>; summary: string } {
  empty();
  const o = outcomeFromToolCall(name, { interpretation: 'test', ...input });
  if (o?.kind !== 'snapshot') throw new Error(`not a model: ${o?.kind}`);
  modelStore.restore(normalizeSnapshotReleases(o.snapshot) as unknown as ModelSnapshot);
  return { snapshot: o.snapshot, summary: o.changeSummary ?? '' };
}

interface Statics { up: number[]; moment: number; at: number }

/** Reactions from the left support to the right, kN upward, and the largest moment with its distance from the left end. */
function statics(): Statics {
  const r = modelStore.solve(false, uiStore.drawPlane2D);
  if (!r || typeof r === 'string') throw new Error(`not solved: ${r}`);
  const across = (nodeId: number) => { const n = modelStore.nodes.get(nodeId)!; return to2D(uiStore.drawPlane2D, n.x, n.y, n.z ?? 0).x; };
  const left = Math.min(...[...modelStore.nodes.keys()].map(across));
  const up = [...r.reactions].sort((a, b) => across(a.nodeId) - across(b.nodeId)).map((x) => x.rz);
  let moment = 0, at = 0;
  for (const ef of r.elementForces) {
    const e = modelStore.elements.get(ef.elementId)!, i = across(e.nodeI), j = across(e.nodeJ);
    for (let k = 0; k <= 600; k++) {
      const m = Math.abs(computeDiagramValueAt('moment', k / 600, ef));
      if (m > moment + 1e-9) { moment = m; at = i + (j - i) * (k / 600) - left; }
    }
  }
  return { up, moment, at };
}

const near = (got: number, want: number) => expect(got).toBeCloseTo(want, 6);
function holds(got: Statics, up: number[], moment: number, at?: number): void {
  expect(got.up.length).toBe(up.length);
  up.forEach((v, k) => near(got.up[k]!, v));
  near(got.moment, moment);
  if (at !== undefined) near(got.at, at);
}

beforeEach(async () => { await setLocale('en'); });

describe('what the tools take for a point load', () => {
  const schema = (name: string) => (toolDefinitions('2d', false).find((t) => t.name === name)!.input_schema.properties as Record<string, { type: string; description: string }>);

  it('create_beam takes a load at midspan, a load at a distance, and the load on its right end it always took', () => {
    const p = schema('create_beam');
    expect(Object.keys(p)).toEqual(['span', 'q', 'support_left', 'support_right', 'section', 'p_tip', 'p_mid', 'p', 'p_at', 'self_weight', 'interpretation']);
    expect(p.p_mid!.description).toMatch(/midspan/);
    expect(p.p_at!.description).toMatch(/from the left end/);
    expect(p.p_tip!.description).toMatch(/right end node, on its support/);
  });

  it('the assistant is told which is which and to ask for a place it was not given, in the plane workspace only', () => {
    const plane = buildSystemPrompt('en', '2d');
    expect(plane).toMatch(/p_mid at midspan, p with p_at at any other distance, p_tip only on the right end node of create_beam, where its support is/);
    expect(plane).toMatch(/When they gave a point load and not its place, ask where with ask_before_building; never choose it/);
    expect(buildSystemPrompt('en', '3d')).not.toMatch(/p_mid|p_at/);
  });

  it('create_cantilever takes a load at a distance from the fixed end beside the one at its tip', () => {
    const p = schema('create_cantilever');
    expect(Object.keys(p)).toEqual(['length', 'p_tip', 'q', 'section', 'p', 'p_at', 'self_weight', 'interpretation']);
    expect(p.p_at!.description).toMatch(/from the fixed end/);
  });
});

describe('10 kN on a 6 m beam on a pin and a roller, without self-weight, by hand', () => {
  it('at midspan (p_mid): 5 kN at each support and 15 kN·m at 3 m', () => {
    drafted('create_beam', { span: 6, p_mid: -10 });
    holds(statics(), [5, 5], 15, 3);
  });

  it('at 3 m (p with p_at): the same', () => {
    drafted('create_beam', { span: 6, p: -10, p_at: 3 });
    holds(statics(), [5, 5], 15, 3);
  });

  it('at the left quarter: 7.5 and 2.5 kN, 11.25 kN·m at 1.5 m', () => {
    drafted('create_beam', { span: 6, p: -10, p_at: 1.5 });
    holds(statics(), [7.5, 2.5], 11.25, 1.5);
  });

  it('at the right quarter: 2.5 and 7.5 kN, 11.25 kN·m at 4.5 m', () => {
    drafted('create_beam', { span: 6, p: -10, p_at: 4.5 });
    holds(statics(), [2.5, 7.5], 11.25, 4.5);
  });

  it.each([
    ['on the right support, as p_tip always put it', { p_tip: -10 }, [0, 10]],
    ['on the right support, asked for by its distance', { p: -10, p_at: 6 }, [0, 10]],
    ['on the left support', { p: -10, p_at: 0 }, [10, 0]],
  ] as const)('%s: the support takes it whole and nothing bends', (_where, load, up) => {
    drafted('create_beam', { span: 6, ...load });
    holds(statics(), [...up], 0);
  });

  it('upward at midspan: the supports pull down 5 kN each and the moment is the same size', () => {
    drafted('create_beam', { span: 6, p_mid: 10 });
    holds(statics(), [-5, -5], 15, 3);
  });

  it('the sum of the reactions is 10 kN in every one of them: only each reaction and the moment tell them apart', () => {
    const cases: Input[] = [{ p_mid: -10 }, { p: -10, p_at: 1.5 }, { p: -10, p_at: 4.5 }, { p_tip: -10 }, { p: -10, p_at: 0 }];
    const seen = cases.map((load) => { drafted('create_beam', { span: 6, ...load }); return statics(); });
    for (const s of seen) near(s.up[0]! + s.up[1]!, 10);
    expect(new Set(seen.map((s) => `${s.up.map((v) => v.toFixed(3)).join("/")} ${s.moment.toFixed(3)}`)).size).toBe(5);
  });

  it('with 10 kN/m as well: 35 kN at each support and 45 + 15 kN·m at midspan', () => {
    drafted('create_beam', { span: 6, q: -10, p_mid: -10 });
    holds(statics(), [35, 35], 60, 3);
  });
});

describe('the same load on the same beam drawn in any plane and either way', () => {
  function drawn(plane: DrawPlane, reversed: boolean, x: number): void {
    empty(plane);
    const node = (u: number, v: number) => { const p = to3D(plane, u, v, { x: 0, y: 0, z: 0 }); return modelStore.addNode(p.x, p.y, p.z); };
    const a = node(2, 5), b = node(8, 5);
    const member = reversed ? modelStore.addElement(b, a) : modelStore.addElement(a, b);
    modelStore.addSupport(a, 'pinned');
    modelStore.addSupport(b, 'rollerX');
    modelStore.addPointLoadOnElement(member, reversed ? 6 - x : x, -10);
  }
  const DRAWN = DRAW_PLANES.flatMap((plane) => [[plane, false], [plane, true]] as const);

  it.each(DRAWN)('plane %s, drawn right to left %s: midspan gives 5 and 5 kN and 15 kN·m at 3 m', (plane, reversed) => {
    drawn(plane, reversed, 3);
    holds(statics(), [5, 5], 15, 3);
    expect(heldLoadFindings()).toEqual([]);
  });

  it.each(DRAWN)('plane %s, drawn right to left %s: the left quarter gives 7.5 and 2.5 kN and 11.25 kN·m at 1.5 m', (plane, reversed) => {
    drawn(plane, reversed, 1.5);
    holds(statics(), [7.5, 2.5], 11.25, 1.5);
    expect(heldLoadFindings()).toEqual([]);
  });

  it.each(DRAWN)('plane %s, drawn right to left %s: on the right support it gives 0 and 10 kN, bends nothing, and the draft says so', (plane, reversed) => {
    drawn(plane, reversed, 6);
    holds(statics(), [0, 10], 0);
    const [found, ...rest] = heldLoadFindings();
    expect(rest).toEqual([]);
    expect(found!.severity).toBe('warning');
    const right = [...modelStore.nodes.values()].find((n) => to2D(plane, n.x, n.y, n.z ?? 0).x === 8)!.id;
    expect(found!.nodeIds).toEqual([right]);
  });

  it('a beam of the tools is drawn in XY whatever plane the project was in', () => {
    uiStore.analysisPlane2D = 'xz';
    drafted('create_beam', { span: 6, p_mid: -10 });
    expect(uiStore.drawPlane2D).toBe('xy');
  });
});

describe('a cantilever, fixed at the left', () => {
  it('5 kN at 1 m from the fixed end of 4 m: 5 kN and 5 kN·m at the root', () => {
    drafted('create_cantilever', { length: 4, p: -5, p_at: 1 });
    holds(statics(), [5], 5, 0);
  });

  it('5 kN at the tip of 3 m and 2 kN at 1 m: 7 kN and 17 kN·m at the root', () => {
    drafted('create_cantilever', { length: 3, p_tip: -5, p: -2, p_at: 1 });
    holds(statics(), [7], 17, 0);
  });
});

describe('what is refused instead of guessed', () => {
  const refused = (name: string, input: Input) => { empty(); return () => outcomeFromToolCall(name, { interpretation: 'test', ...input }); };

  it.each([
    ['a load with no place', 'create_beam', { span: 6, p: -10 }, /p needs p_at.*ask them where instead of choosing a place; nothing was built/],
    ['a place with no load, beside a load on the right end', 'create_beam', { span: 6, p_tip: -10, p_at: 3 }, /p_at says where p acts and there is no p.*nothing was built/],
    ['a place past the right end', 'create_beam', { span: 6, p: -10, p_at: 7 }, /p_at must lie between 0 and 6 m, got 7: the load would be off the member; nothing was built/],
    ['a place before the left end', 'create_beam', { span: 6, p: -10, p_at: -1 }, /p_at must lie between 0 and 6 m, got -1/],
    ['midspan said twice', 'create_beam', { span: 6, p_mid: -10, p: -10, p_at: 3 }, /p acts at 3 m, where p_mid already acts: write one load there/],
    ['the right end said twice', 'create_beam', { span: 6, p_tip: -10, p: -10, p_at: 6 }, /p acts at 6 m, where p_tip already acts/],
    ['a cantilever load with no place', 'create_cantilever', { length: 3, p: -5 }, /p needs p_at, the distance from the fixed end/],
    ['a cantilever load past its tip', 'create_cantilever', { length: 3, p: -5, p_at: 3.5 }, /p_at must lie between 0 and 3 m, got 3.5/],
    ['the tip of a cantilever said twice', 'create_cantilever', { length: 3, p_tip: -5, p: -5, p_at: 3 }, /p acts at 3 m, where p_tip already acts/],
    ['a place that is no number', 'create_beam', { span: 6, p: -10, p_at: Number.NaN }, /p_at must be a finite number/],
  ] as const)('%s', (_what, name, input, message) => {
    expect(refused(name, input)).toThrow(message);
    expect(modelStore.nodes.size).toBe(0);
  });

  it('a place written as text is no call at all', () => {
    empty();
    expect(outcomeFromToolCall('create_beam', { interpretation: 'test', span: 6, p: -10, p_at: 'mid' })).toBeNull();
  });

  it('zeros filled in for what was not asked build no load and refuse nothing', () => {
    const { snapshot } = drafted('create_beam', { span: 6, q: -10, p_tip: 0, p_mid: 0, p: 0, p_at: 0 });
    expect((snapshot.loads as unknown[]).length).toBe(1);
    holds(statics(), [30, 30], 45, 3);
  });
});

describe('the draft says where each point load is', () => {
  it.each([
    ['create_beam', { span: 6, p_mid: -10 }, 'Beam 6 m, P = -10 kN at midspan'],
    ['create_beam', { span: 6, p: -10, p_at: 1.5 }, 'Beam 6 m, P = -10 kN at 1.5 m from the left end'],
    ['create_beam', { span: 6, q: -10, p_tip: -50 }, 'Beam 6 m, q = -10 kN/m, P = -50 kN at the right end'],
    ['create_beam', { span: 6, p_tip: -1, p_mid: -2, p: -3, p_at: 2 }, 'Beam 6 m, P = -1 kN at the right end, P = -2 kN at midspan, P = -3 kN at 2 m from the left end'],
    ['create_cantilever', { length: 3, p_tip: -5, q: -2 }, 'Cantilever 3 m, q = -2 kN/m, P = -5 kN at the tip'],
    ['create_cantilever', { length: 4, p: -5, p_at: 1 }, 'Cantilever 4 m, P = -5 kN at 1 m from the fixed end'],
  ] as const)('%s %j', (name, input, summary) => {
    expect(drafted(name, input).summary).toBe(summary);
  });

  it('in Spanish, with the decimal comma', async () => {
    await setLocale('es');
    expect(drafted('create_beam', { span: 7.5, p: -10, p_at: 2.5 }).summary).toBe('Viga 7,5 m, P = -10 kN a 2,5 m del extremo izquierdo');
    expect(drafted('create_beam', { span: 6, p_mid: -10 }).summary).toBe('Viga 6 m, P = -10 kN en el centro de la luz');
  });
});

describe('a point load on a support that holds it is told before the draft is applied', () => {
  const found = () => draftFindings().filter((f) => f.text.startsWith('Point loads on a support'));

  it('the load create_beam puts on its right end, which is how a load asked at midspan came to bend nothing', () => {
    drafted('create_beam', { span: 6, p_tip: -10 });
    const [f] = found();
    expect(f!.severity).toBe('warning');
    expect(f!.text).toBe('Point loads on a support that takes them whole: 1. They go straight into the support and stress no member. If they were meant within the span, correct their position.');
    expect(f!.nodeIds).toEqual([2]);
  });

  it.each([
    ['at midspan', 'create_beam', { span: 6, p_mid: -10 }],
    ['at a quarter', 'create_beam', { span: 6, p: -10, p_at: 1.5 }],
    ['at the tip of a cantilever', 'create_cantilever', { length: 3, p_tip: -5 }],
    ['along a roller that lets it go', 'create_beam', { span: 6, p_mid: -10, support_right: 'rollerZ' }],
    ['a beam with only a distributed load', 'create_beam', { span: 6, q: -10 }],
  ] as const)('nothing is said of a load %s', (_where, name, input) => {
    drafted(name, input);
    expect(found()).toEqual([]);
  });

  it('a load at the fixed end of a cantilever, and one on each support of a beam, are counted', () => {
    drafted('create_cantilever', { length: 3, p: -5, p_at: 0 });
    expect(found()[0]!.nodeIds).toEqual([1]);
    drafted('create_beam', { span: 6, p_tip: -10, p: -10, p_at: 0 });
    expect(found()[0]!.text).toMatch(/whole: 2\./);
    expect(found()[0]!.nodeIds.sort()).toEqual([1, 2]);
  });

  it('a load the support holds only in part is not said to be taken whole', () => {
    drafted('create_beam', { span: 6, q: -10 });
    modelStore.addNodalLoad(2, 5, -10);
    expect(found(), 'the roller lets the push along the beam go').toEqual([]);
    drafted('create_beam', { span: 6, q: -10 });
    modelStore.addNodalLoad(1, 0, 0, 8);
    expect(found(), 'a pin holds no moment').toEqual([]);
    drafted('create_beam', { span: 6, q: -10 });
    modelStore.addNodalLoad(1, 5, -10);
    expect(found()[0]!.nodeIds, 'the pin holds both').toEqual([1]);
    drafted('create_cantilever', { length: 3, q: -2 });
    modelStore.addNodalLoad(1, 5, -10, 8);
    expect(found()[0]!.nodeIds, 'the fixed end holds the three').toEqual([1]);
  });

  it('a frame or a truss loads its support nodes as a matter of course: nothing is said', () => {
    drafted('create_portal_frame', { width: 6, height: 4, q_beam: -10, h_lateral: 5 });
    modelStore.addNodalLoad(1, 0, -10);
    expect(found()).toEqual([]);
    drafted('create_truss', { span: 12, height: 2, n_panels: 4, top_load: -10 });
    modelStore.addNodalLoad(1, 0, -10);
    expect(found()).toEqual([]);
  });
});

describe('the load the tool was told, with the new places', () => {
  const call = (name: string, input: Input) => ({ name, input: { interpretation: 'test', ...input } });

  it.each([
    ['create_beam', { span: 6, p_mid: -10 }, { down: 10, across: 0, rootMoment: null }],
    ['create_beam', { span: 6, q: -10, p: -5, p_at: 2 }, { down: 65, across: 0, rootMoment: null }],
    ['create_beam', { span: 6, q: -10, p_tip: -1, p_mid: -2, p: -3, p_at: 2 }, { down: 66, across: 0, rootMoment: null }],
    ['create_cantilever', { length: 4, p: -5, p_at: 1 }, { down: 5, across: 0, rootMoment: 5 }],
    ['create_cantilever', { length: 3, p_tip: -5, q: -2, p: -2, p_at: 1 }, { down: 13, across: 0, rootMoment: 26 }],
  ] as const)('%s %j', (name, input, told) => {
    expect(interpretedLoad(call(name, input))).toEqual(told);
  });

  it.each([
    ['create_beam', { span: 6, p_mid: -10 }, 'Interpreted load: 10 kN downward. The reactions solved carry it.'],
    ['create_beam', { span: 6, q: -10, p: -5, p_at: 2 }, 'Interpreted load: 65 kN downward. The reactions solved carry it.'],
    ['create_cantilever', { length: 4, p: -5, p_at: 1 }, 'Interpreted load: 5 kN downward. The reactions solved carry it.'],
  ] as const)('%s %j agrees with what the engine solves', (name, input, text) => {
    drafted(name, input);
    expect(checkedLoad(interpretedLoad(call(name, input)), solvedLoad())).toEqual({ agrees: true, text });
  });

  it('a load moved along the cantilever after it was drafted shows in the root moment', () => {
    drafted('create_cantilever', { length: 4, p: -5, p_at: 3 });
    const check = checkedLoad(interpretedLoad(call('create_cantilever', { length: 4, p: -5, p_at: 1 })), solvedLoad())!;
    expect(check.agrees).toBe(false);
    expect(check.text).toMatch(/15 kN·m at the fixed end for 5 kN·m/);
  });
});
