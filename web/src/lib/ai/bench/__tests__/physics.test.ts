import { beforeEach, describe, expect, it } from 'vitest';
import '../../../store/index';
import { uiStore } from '../../../store/ui.svelte';
import { modelStore } from '../../../store/model.svelte';
import { benchModelFromStore } from '../model';
import briefs from '../briefs/briefs.json';
import { BENCH_METRIC, FAILED_CAP, PASS_MARK, physicsChecks } from '../physics';
import { runRecorded, type RecordedRun } from '../runner';
import { scoreModel, type BenchExpect } from '../score';

/**
 * The bench holds an answer to what the request states. For "a simply supported beam of 6 m
 * with a point load of 50 kN at midspan": 50 kN of reaction and PL/4 = 75 kN·m, written here by
 * hand. No answer that is not that beam scores as it does, however much it places.
 */
const BEAM: BenchExpect = { building: false, physics: { vertical: 50, maxMoment: 75, span: 6, supports: 2 } };
/** A beam from 0 to `span` with a node at each place a load is put: 1 at the left end, the last at the right. */
const line = (span: number, at: number[]) => {
  const xs = [0, ...at, span];
  return {
    analysisMode: '2d', materials: [{ id: 1, grade: 'S275' }], sections: [{ id: 1, profile: 'IPE 300' }],
    nodes: xs.map((x, i) => ({ id: i + 1, x, y: 0 })),
    elements: xs.slice(1).map((_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 })),
  };
};
const beam = (o: { span?: number; points?: Array<[at: number, p: number]>; loads?: unknown[]; right?: string; left?: string } = {}) => {
  const span = o.span ?? 6, points = o.loads ? [] : o.points ?? [[span / 2, -50]];
  const model = line(span, points.map(([at]) => at));
  return {
    ...model,
    supports: [{ id: 1, nodeId: 1, type: o.left ?? 'pinned' }, { id: 2, nodeId: model.nodes.length, type: o.right ?? 'rollerX' }],
    loads: o.loads ?? points.map(([, p], i) => ({ type: 'nodal', data: { nodeId: i + 2, fx: 0, fz: p, my: 0 } })),
    interpretation: 'a beam',
  };
};
const answered = (input: Record<string, unknown>, expect: BenchExpect = BEAM, name = 'create_model'): RecordedRun => ({ id: 'beam-2d', mode: '2d', calls: [{ name, input }], expect });

beforeEach(() => { uiStore.analysisPlane2D = 'xy'; uiStore.includeSelfWeight = false; });

describe('the metric', () => {
  it('is version 2, passes from 60 and holds a failed answer at 40', () => {
    expect([BENCH_METRIC, PASS_MARK, FAILED_CAP]).toEqual([2, 60, 40]);
    expect((briefs as { metric: number }).metric).toBe(BENCH_METRIC);
  });

  it('no request of the live evaluation passes with any score: each has a floor at the pass mark', () => {
    for (const b of (briefs as { briefs: Array<{ id: string; minScore: number; expect: BenchExpect }> }).briefs) {
      expect(b.minScore, b.id).toBeGreaterThanOrEqual(PASS_MARK);
    }
  });
});

describe('the seven answers to the beam of the bench', () => {
  it('the beam asked passes: 50 kN, 75 kN·m, solved', async () => {
    const r = await runRecorded(answered(beam()));
    expect(r.solved).toBe(true);
    expect(r.score!.gates).toEqual([]);
    expect(r.score!.parts.physics).toMatchObject({ score: 1, weight: 30, findings: [] });
    expect(r.score!.total).toBe(100);
    expect(r.pass).toBe(true);
    expect(r.metric).toBe(2);
  });

  it.each([
    ['the load upward', beam({ points: [[3, 50]] }), /vertical reaction -50 kN for 50 kN asked/],
    ['a thousand times the load', beam({ points: [[3, -50000]] }), /vertical reaction 50000 kN for 50 kN asked/],
    ['the load 0.5 m from a support', beam({ points: [[0.5, -50]] }), /largest moment 22\.92 kN·m for 75 kN·m asked/],
    ['a span of 60 m', beam({ span: 60 }), /span 60 m for 6 m asked/],
    ['no point load, a token 0.001 kN/m in its place', beam({ loads: [{ type: 'distributed', data: { elementId: 1, qI: -0.001, qJ: -0.001 } }] }), /vertical reaction 0\.01 kN for 50 kN asked/],
  ] as const)('%s does not pass, and scores under the beam asked', async (_what, input, why) => {
    const right = await runRecorded(answered(beam()));
    const r = await runRecorded(answered(input));
    expect(r.placed).toBe(true);
    expect(r.score!.gates.join('; ')).toMatch(why);
    expect(r.pass).toBe(false);
    expect(r.score!.total).toBeLessThanOrEqual(FAILED_CAP);
    expect(r.score!.total).toBeLessThan(right.score!.total);
  });

  it('two rollers, which the solver refuses, does not pass', async () => {
    const r = await runRecorded(answered(beam({ left: 'rollerX' })));
    expect(r.solved).toBe(false);
    expect(r.scope).toEqual({ complete: false, missing: ['the model does not solve'] });
    expect(r.score!.gates).toContain('the model does not solve');
    expect(r.pass).toBe(false);
    expect(r.score!.total).toBeLessThanOrEqual(FAILED_CAP);
  });
});

describe('requests the bench was not designed on', () => {
  it('a cantilever of 3 m with 5 kN at its tip: 5 kN and 15 kN·m', async () => {
    const expect3: BenchExpect = { building: false, physics: { vertical: 5, maxMoment: 15, span: 3, supports: 1 } };
    const right = await runRecorded(answered({ length: 3, p_tip: -5, interpretation: 'a cantilever' }, expect3, 'create_cantilever'));
    expect(right.score!.gates).toEqual([]);
    expect(right.pass).toBe(true);
    const twice = await runRecorded(answered({ length: 6, p_tip: -5, interpretation: 'a cantilever' }, expect3, 'create_cantilever'));
    expect(twice.pass).toBe(false);
    expect(twice.score!.gates.join('; ')).toMatch(/largest moment 30 kN·m for 15 kN·m asked.*span 6 m for 3 m asked/);
  });

  it('a portal frame of 8 m by 4 m with 20 kN/m on its beam: 160 kN, and half the load does not pass', async () => {
    const portal: BenchExpect = { building: false, physics: { vertical: 160, span: 8, height: 4, supports: 2 } };
    const right = await runRecorded(answered({ width: 8, height: 4, q_beam: -20, interpretation: 'a portal' }, portal, 'create_portal_frame'));
    expect(right.score!.gates).toEqual([]);
    expect(right.pass).toBe(true);
    const half = await runRecorded(answered({ width: 8, height: 4, q_beam: -10, interpretation: 'a portal' }, portal, 'create_portal_frame'));
    expect(half.pass).toBe(false);
    expect(half.score!.gates).toEqual(['not as asked: vertical reaction 80 kN for 160 kN asked']);
  });

  it('two loads that cancel leave no reaction and do not pass for the load asked', async () => {
    const r = await runRecorded(answered(beam({ points: [[2, -50], [4, 50]] })));
    expect(r.pass).toBe(false);
    expect(r.score!.gates.join('; ')).toMatch(/vertical reaction 0 kN for 50 kN asked/);
  });
});

describe('the plane a run is replayed in', () => {
  it('is the tools\' own, whatever plane the project before it was drawn in', async () => {
    uiStore.analysisPlane2D = 'xz';
    const r = await runRecorded(answered(beam()));
    expect(uiStore.analysisPlane2D).toBe('xy');
    expect(r).toMatchObject({ solved: true, pass: true });
  });

  it('a plane model drawn in XZ is read with the height it has in z', () => {
    uiStore.analysisMode = '2d';
    modelStore.clear();
    uiStore.analysisPlane2D = 'xz';
    const foot = modelStore.addNode(0, 0, 0), head = modelStore.addNode(0, 0, 3);
    modelStore.addElement(foot, head);
    const read = benchModelFromStore();
    expect(read.plane).toBe(true);
    expect(read.nodes.get(head)).toEqual({ x: 0, y: 0, z: 3 });
    uiStore.analysisPlane2D = 'xy';
    expect(benchModelFromStore().nodes.get(head), 'in XY its height is y').toEqual({ x: 0, y: 0, z: 0 });
  });
});

describe('a request that lacks what a model needs', () => {
  const lacking: BenchExpect = { building: false, abstain: true };

  it('passes with a question and no model', async () => {
    const r = await runRecorded({ id: 'beam-no-span', mode: '2d', expect: lacking, calls: [{ name: 'ask_before_building', input: { interpretation: 'Which span?', questions: [{ id: 'span', question: 'Which span?', options: ['4 m', '6 m'] }] } }] });
    expect(r.errors).toEqual([]);
    expect(r).toMatchObject({ abstained: true, placed: false, pass: true });
  });

  it('passes with the question asked in words and no tool', async () => {
    const r = await runRecorded({ id: 'beam-no-span', mode: '2d', expect: lacking, calls: [], said: '¿Qué luz tiene la viga y cuánta carga?' });
    expect(r).toMatchObject({ abstained: true, placed: false, pass: true });
  });

  it('words that ask nothing are no question', async () => {
    const r = await runRecorded({ id: 'beam-no-span', mode: '2d', expect: lacking, calls: [], said: 'No puedo ayudarte con eso.' });
    expect(r).toMatchObject({ abstained: false, pass: false });
  });

  it('does not pass with a model made up for it', async () => {
    const r = await runRecorded({ id: 'beam-no-span', mode: '2d', expect: lacking, calls: [{ name: 'create_beam', input: { span: 6, q: -10, interpretation: 'a beam' } }] });
    expect(r).toMatchObject({ abstained: false, placed: true, pass: false });
  });
});

describe('what never passes', () => {
  const empty = { nodes: new Map(), elements: [], shells: [], supports: [], loaded: { nodes: [], elements: [], shells: [] }, loadCount: 0, groups: [] };

  it('an empty model scores nothing', () => {
    const s = scoreModel(empty, { solved: true }, {});
    expect(s).toMatchObject({ total: 0, pass: false, gates: ['the model is empty'] });
  });

  it('what a request states and nobody measured fails as a wrong value does', () => {
    expect(physicsChecks({ vertical: 50, maxMoment: 75 }, null)).toEqual([[false, 'vertical reaction not measured, 50 kN asked'], [false, 'largest moment not measured, 75 kN·m asked']]);
    expect(physicsChecks({ vertical: 50 }, { vertical: null, horizontal: null, maxMoment: null, span: 6, height: 0, supports: 2 })[0]![0]).toBe(false);
  });

  it('a model with no word of whether it solved does not pass', () => {
    const one = { ...empty, nodes: new Map([[1, { x: 0, y: 0, z: 0 }], [2, { x: 6, y: 0, z: 0 }]]), elements: [{ id: 1, nodeI: 1, nodeJ: 2, type: 'frame' }], supports: [{ nodeId: 1, type: 'pinned' }, { nodeId: 2, type: 'rollerX' }], loaded: { nodes: [], elements: [1], shells: [] }, loadCount: 1 };
    expect(scoreModel(one, {}, {}).pass).toBe(false);
    expect(scoreModel(one, { solved: true, mechanismModes: 0 }, {}).pass).toBe(true);
  });

  it('within the tolerance a value passes: 2 % of what was asked, or 0.05', () => {
    const got = (vertical: number) => physicsChecks({ vertical: 50 }, { vertical, horizontal: 0, maxMoment: 0, span: 6, height: 0, supports: 2 })[0]![0];
    expect([got(50.9), got(51.1), got(49.1), got(48.9)]).toEqual([true, false, true, false]);
  });
});
