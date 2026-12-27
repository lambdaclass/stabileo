import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../store/index';
import { modelStore } from '../../store/model.svelte';
import { historyStore, type ModelSnapshot } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { setLocale } from '../../i18n';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { checkedLoad, interpretedLoad, READ, solvedLoad } from '../interpreted-load';
import { numericParams } from '../capabilities/actions';

type Input = Record<string, unknown>;
const call = (name: string, input: Input) => ({ name, input: { interpretation: 'test', ...input } });

function placed(name: string, input: Input, mode: '2d' | '3d' = '2d'): void {
  uiStore.analysisMode = mode;
  uiStore.includeSelfWeight = false;
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  const o = outcomeFromToolCall(name, { interpretation: 'test', ...input });
  if (o?.kind !== 'snapshot') throw new Error(`no model: ${o?.kind}`);
  modelStore.restore(o.snapshot as unknown as ModelSnapshot);
}
const checked = (name: string, input: Input) => checkedLoad(interpretedLoad(call(name, input)), solvedLoad());

beforeEach(async () => { uiStore.analysisPlane2D = 'xy'; await setLocale('en'); });
afterEach(async () => { await setLocale('en'); });

describe('what a tool was told to load, by hand', () => {
  it.each([
    ['create_beam', { span: 6, q: -10 }, { down: 60, across: 0, rootMoment: null }],
    ['create_beam', { span: 6, q: -10, p_tip: -50 }, { down: 110, across: 0, rootMoment: null }],
    ['create_cantilever', { length: 3, p_tip: -5, q: -2 }, { down: 11, across: 0, rootMoment: 24 }],
    ['create_continuous_beam', { spans: [4, 5, 4], q: -8 }, { down: 104, across: 0, rootMoment: null }],
    ['create_portal_frame', { width: 6, height: 4, q_beam: -10, h_lateral: 5 }, { down: 60, across: 5, rootMoment: null }],
    ['create_multi_story_frame', { n_bays: 2, n_floors: 2, bay_width: 5, floor_height: 3, q_beam: -10 }, { down: 200, across: 0, rootMoment: null }],
    ['create_multi_story_frame', { n_bays: 2, n_floors: 3, bay_width: 5, floor_height: 3, h_lateral: 4 }, { down: 0, across: 12, rootMoment: null }],
  ] as const)('%s %j', (name, input, told) => {
    expect(interpretedLoad(call(name, input))).toEqual(told);
  });

  it.each([
    ['a model written member by member', 'create_model', { nodes: [], elements: [] }],
    ['an edit', 'edit_model', { changes: [] }],
    ['a change of section', 'change_section', { section: 'IPE 300' }],
    ['a tool that does not exist', 'delete_everything', {}],
    ['a generator with a value it does not have', 'create_beam', { span: 6, load: -10 }],
    ['a generator with a length that is no number', 'create_beam', { span: '6,5', q: -10 }],
  ] as const)('%s gives no total, and nothing is said of it', (_what, name, input) => {
    expect(interpretedLoad(call(name, input))).toBeNull();
  });

  it('no call, no total', () => {
    expect(interpretedLoad(null)).toBeNull();
  });

  it.each([
    ['create_beam', ['p_tip', 'q', 'span']],
    ['create_cantilever', ['length', 'p_tip', 'q']],
    ['create_continuous_beam', ['q', 'spans']],
    ['create_portal_frame', ['h_lateral', 'height', 'q_beam', 'width']],
    ['create_multi_story_frame', ['bay_width', 'floor_height', 'h_lateral', 'n_bays', 'n_floors', 'q_beam']],
  ] as const)('%s is read whole: every number its tool takes is one the total is worked out from', (name, numbers) => {
    expect([...numericParams(name)].sort()).toEqual(numbers);
    expect([...READ[name]!].sort()).toEqual(numbers);
  });

  it('a tool whose numbers are not all read gives no total', () => {
    expect(Object.keys(READ).sort()).toEqual(['create_beam', 'create_cantilever', 'create_continuous_beam', 'create_multi_story_frame', 'create_portal_frame']);
    expect(interpretedLoad(call('create_truss', { span: 12, height: 2, n_panels: 6 }))).toBeNull();
  });
});

describe('eleven models that carry the load they were told: none is called wrong', () => {
  const CONTROLS: ReadonlyArray<readonly [string, Input, string]> = [
    ['create_beam', { span: 6, q: -10 }, 'Interpreted load: 60 kN downward. The reactions solved carry it.'],
    ['create_beam', { span: 6, p_tip: -50 }, 'Interpreted load: 50 kN downward. The reactions solved carry it.'],
    ['create_beam', { span: 6, q: -10, p_tip: -50 }, 'Interpreted load: 110 kN downward. The reactions solved carry it.'],
    ['create_beam', { span: 7.5, q: -12.5, support_left: 'fixed', support_right: 'fixed' }, 'Interpreted load: 93.75 kN downward. The reactions solved carry it.'],
    ['create_cantilever', { length: 3, p_tip: -5 }, 'Interpreted load: 5 kN downward. The reactions solved carry it.'],
    ['create_cantilever', { length: 3, q: -2 }, 'Interpreted load: 6 kN downward. The reactions solved carry it.'],
    ['create_cantilever', { length: 3, p_tip: -5, q: -2 }, 'Interpreted load: 11 kN downward. The reactions solved carry it.'],
    ['create_continuous_beam', { spans: [4, 5, 4], q: -8 }, 'Interpreted load: 104 kN downward. The reactions solved carry it.'],
    ['create_portal_frame', { width: 6, height: 4, q_beam: -10, h_lateral: 5 }, 'Interpreted load: 60 kN downward, 5 kN sideways. The reactions solved carry it.'],
    ['create_multi_story_frame', { n_bays: 2, n_floors: 2, bay_width: 5, floor_height: 3, q_beam: -10, h_lateral: 4 }, 'Interpreted load: 200 kN downward, 8 kN sideways. The reactions solved carry it.'],
    ['create_portal_frame', { width: 6, height: 4, h_lateral: 5 }, 'Interpreted load: 5 kN sideways. The reactions solved carry it.'],
  ];

  it.each(CONTROLS)('%s %j', (name, input, says) => {
    placed(name, input);
    expect(checked(name, input)).toEqual({ agrees: true, text: says });
  });

  it('with the members\' own weight counted in the project, it is still the load told that is compared', () => {
    placed('create_beam', { span: 6, q: -10 });
    uiStore.includeSelfWeight = true;
    expect(checked('create_beam', { span: 6, q: -10 })?.agrees).toBe(true);
    uiStore.includeSelfWeight = false;
  });

  it('an upward load asked upward agrees too: −60 kN downward', () => {
    placed('create_beam', { span: 6, q: 10 });
    expect(checked('create_beam', { span: 6, q: 10 })).toEqual({ agrees: true, text: 'Interpreted load: -60 kN downward. The reactions solved carry it.' });
  });
});

describe('a model that carries another load than the one told is said so', () => {
  const stored = () => modelStore.loads.map((l) => l.data as { id: number; qI?: number; qJ?: number });

  it('the load stored with its sign reversed: −60 kN of reaction for 60 kN downward', () => {
    placed('create_beam', { span: 6, q: -10 });
    modelStore.updateLoad(stored()[0]!.id, { qI: 10, qJ: 10 });
    expect(checked('create_beam', { span: 6, q: -10 })).toEqual({ agrees: false, text: 'The reactions solved are not the interpreted load: -60 kN of vertical reaction for 60 kN downward. Check the loads and the supports before using these results.' });
  });

  it('the tip load that never reached the solve: 6 kN and 9 kN·m for 11 kN and 24 kN·m', () => {
    placed('create_cantilever', { length: 3, p_tip: -5, q: -2 });
    const tip = modelStore.loads.find((l) => l.type === 'nodal')!;
    modelStore.removeLoad((tip.data as { id: number }).id);
    expect(checked('create_cantilever', { length: 3, p_tip: -5, q: -2 })).toEqual({ agrees: false, text: 'The reactions solved are not the interpreted load: 6 kN of vertical reaction for 11 kN downward; 9 kN·m at the fixed end for 24 kN·m. Check the loads and the supports before using these results.' });
  });

  it('a thousand times the load', () => {
    placed('create_beam', { span: 6, q: -10 });
    modelStore.updateLoad(stored()[0]!.id, { qI: -10000, qJ: -10000 });
    expect(checked('create_beam', { span: 6, q: -10 })?.text).toContain('60000 kN of vertical reaction for 60 kN downward');
  });

  it('the same total put elsewhere: 5 kN spread along the cantilever, 7.5 kN·m at its root for 15 kN·m', () => {
    placed('create_cantilever', { length: 3, p_tip: -5 });
    const tip = modelStore.loads.find((l) => l.type === 'nodal')!;
    modelStore.removeLoad((tip.data as { id: number }).id);
    modelStore.addDistributedLoad(1, -5 / 3, -5 / 3);
    expect(checked('create_cantilever', { length: 3, p_tip: -5 })).toEqual({ agrees: false, text: 'The reactions solved are not the interpreted load: 7.5 kN·m at the fixed end for 15 kN·m. Check the loads and the supports before using these results.' });
  });

  it('the push sideways left out of a portal frame', () => {
    placed('create_portal_frame', { width: 6, height: 4, q_beam: -10 });
    expect(checked('create_portal_frame', { width: 6, height: 4, q_beam: -10, h_lateral: 5 })).toEqual({ agrees: false, text: 'The reactions solved are not the interpreted load: 0 kN of horizontal reaction for 5 kN sideways. Check the loads and the supports before using these results.' });
  });

  it('the push on one of the storeys left out of a frame of two', () => {
    placed('create_multi_story_frame', { n_bays: 2, n_floors: 2, bay_width: 5, floor_height: 3, q_beam: -10, h_lateral: 4 });
    const push = modelStore.loads.find((l) => l.type === 'nodal')!;
    modelStore.removeLoad((push.data as { id: number }).id);
    expect(checked('create_multi_story_frame', { n_bays: 2, n_floors: 2, bay_width: 5, floor_height: 3, q_beam: -10, h_lateral: 4 })?.text).toContain('4 kN of horizontal reaction for 8 kN sideways');
  });

  it('in Spanish, with its decimal mark', async () => {
    placed('create_beam', { span: 7.5, q: -12.5 });
    await setLocale('es');
    expect(checked('create_beam', { span: 7.5, q: -12.5 })?.text).toBe('Carga interpretada: 93,75 kN hacia abajo. Las reacciones calculadas la equilibran.');
  });
});

describe('where nothing can be said, nothing is', () => {
  it('a beam with no load told: two forces that cancel would read the same', () => {
    placed('create_beam', { span: 6 });
    expect(checked('create_beam', { span: 6 })).toBeNull();
  });

  it('a model that does not solve', () => {
    placed('create_beam', { span: 6, q: -10 });
    for (const s of [...modelStore.supports.values()]) modelStore.removeSupport(s.id);
    expect(solvedLoad()).toBeNull();
    expect(checked('create_beam', { span: 6, q: -10 })).toBeNull();
  });

  it('a project that still waits for its drawing plane', () => {
    placed('create_beam', { span: 6, q: -10 });
    uiStore.analysisPlane2D = undefined;
    expect(solvedLoad()).toBeNull();
  });

  it('a space model', () => {
    placed('create_portal_frame_3d', { width: 6, depth: 4, height: 3 }, '3d');
    expect(solvedLoad()).toBeNull();
  });
});
