import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../store/index';
import { modelStore } from '../../store/model.svelte';
import { historyStore, type ModelSnapshot } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { setLocale } from '../../i18n';
import { runGlobalSolve } from '../../engine/live-calc';
import { buildModel } from '../browser-provider';
import { buildModelContext } from '../client';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { AiToolCallError } from '../capabilities';
import { toolDefinitions } from '../capabilities/registry';
import { draftFindings } from '../draft-check';
import { FORCE_LARGE_KN, LINE_LOAD_LARGE_KN_M, MEMBER_LONG_M, MEMBER_SHORT_M, magnitudeFindings } from '../draft-magnitudes';
import { placeGenerated } from '../generated-place';
import { projectAids } from '../project-aids';
import { CREDS, answers, called, said } from './provider-replay';

/**
 * What the assistant writes is what the model holds: a size out of any usual range is shown
 * before applying and never corrected by guessing, a material nobody named is the project's,
 * and a generator of space structures is not run in a plane.
 */

function start(mode: '2d' | '3d' | 'pro' = '2d'): void {
  uiStore.analysisMode = mode;
  uiStore.includeSelfWeight = false;
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
}

function drafted(name: string, input: Record<string, unknown>, aids = projectAids()): void {
  start();
  const o = outcomeFromToolCall(name, { interpretation: 'test', ...input }, undefined, false, aids);
  if (o?.kind !== 'snapshot') throw new Error(`no model: ${o?.kind}`);
  modelStore.restore(o.snapshot as unknown as ModelSnapshot);
}

const warnings = () => draftFindings().filter((f) => f.severity === 'warning');
const steel = () => [...modelStore.materials.values()].map((m) => ({ name: m.name, fy: (m as { fy?: number }).fy }));

beforeEach(async () => { vi.unstubAllGlobals(); await setLocale('en'); });
afterEach(async () => { vi.unstubAllGlobals(); await setLocale('en'); });

describe('a size out of any usual range is shown before applying, and nothing is changed', () => {
  it('the limits: members over 200 m or under 0.1 m, line loads over 1000 kN/m, point loads over 10 000 kN', () => {
    expect([MEMBER_LONG_M, MEMBER_SHORT_M, LINE_LOAD_LARGE_KN_M, FORCE_LARGE_KN]).toEqual([200, 0.1, 1000, 10000]);
  });

  it('a 6 m beam with 10 kN/m warns of nothing', () => {
    drafted('create_beam', { span: 6, q: -10 });
    expect(draftFindings()).toEqual([]);
  });

  it('a 6000 m beam is drawn as written and its length is shown', () => {
    drafted('create_beam', { span: 6000, q: -10 });
    expect(Math.max(...[...modelStore.nodes.values()].map((n) => n.x))).toBe(6000);
    expect(warnings()).toEqual([expect.objectContaining({ text: 'Members longer than 200 m: 1 (the longest, 6000 m). Check that lengths are in meters.', count: 1, elementIds: [1] })]);
  });

  it('10 000 kN/m is kept as written and shown', () => {
    drafted('create_beam', { span: 6, q: -10000 });
    expect(modelStore.loads.map((l) => (l.data as { qI: number }).qI)).toEqual([-10000]);
    expect(warnings().map((f) => f.text)).toEqual(['Line loads above 1000 kN/m: 1 (the largest, 10000 kN/m). Check that they are in kN/m.']);
  });

  it('a 6 mm beam is shown, in the decimal mark of the language', async () => {
    drafted('create_beam', { span: 0.006, q: -10 });
    expect(warnings().map((f) => f.text)).toContain('Members shorter than 0.1 m: 1 (the shortest, 0.006 m). Check that lengths are in meters.');
    await setLocale('es');
    expect(magnitudeFindings().map((f) => f.text)).toEqual(['Barras de menos de 0,1 m: 1 (la más corta, 0,006 m). Revisá que las longitudes estén en metros.']);
  });

  it('a portal frame 6000 m wide and 4000 m high: its three members, once', () => {
    drafted('create_portal_frame', { width: 6000, height: 4000 });
    expect(warnings()).toEqual([expect.objectContaining({ text: 'Members longer than 200 m: 3 (the longest, 6000 m). Check that lengths are in meters.', count: 1, elementIds: [1, 2, 3] })]);
  });

  it('a point load of 50 000 kN names its node', () => {
    drafted('create_beam', { span: 6 });
    modelStore.addNodalLoad(2, 0, -50000, 0);
    expect(magnitudeFindings()).toEqual([expect.objectContaining({ text: 'Point loads above 10000 kN: 1 (the largest, 50000 kN). Check that they are in kN.', nodeIds: [2] })]);
  });

  it('at the limit itself nothing is said: 200 m and 1000 kN/m are let through', () => {
    drafted('create_beam', { span: 200, q: -1000 });
    expect(magnitudeFindings()).toEqual([]);
  });

  it.each([
    ['a comma for the decimal mark', { span: '6,5', q: -10 }],
    ['a length with its unit', { span: '6 m', q: -10 }],
  ] as const)('%s is not read as some other number: the call is not run', (_what, input) => {
    start();
    expect(outcomeFromToolCall('create_beam', { interpretation: 'test', ...input })).toBeNull();
  });

  it.each([
    ['a span of zero', { span: 0, q: -10 }, /span must be a positive number, got 0/],
    ['a negative span', { span: -6, q: -10 }, /span must be a positive number, got -6/],
    ['a parameter the generator does not have', { span: 6, load: -10 }, /create_beam has no parameter "load"; nothing was built/],
  ] as const)('%s is refused saying why', (_what, input, why) => {
    start();
    expect(() => outcomeFromToolCall('create_beam', { interpretation: 'test', ...input })).toThrow(why);
  });

  it('a load of zero is no load, and the beam is drawn without one', () => {
    drafted('create_beam', { span: 6, q: 0 });
    expect(modelStore.loads).toEqual([]);
  });

  it.each([
    ['create_roof_truss', { span_m: 12 }],
    ['create_structure', { kind: 'dome', span_m: 20 }],
    ['create_footbridge', { span_m: 20 }],
  ] as const)('what %s draws with its own values warns of nothing', (name, input) => {
    start('3d');
    const o = outcomeFromToolCall(name, { interpretation: 'test', ...input });
    if (o?.kind !== 'generated') throw new Error(`not generated: ${o?.kind}`);
    placeGenerated(o.spec, '2026-01-01T00:00:00Z');
    expect(magnitudeFindings()).toEqual([]);
  });
});

describe('a material nobody named is the steel of the project', () => {
  const aids = (steelGrade: string) => ({ ...projectAids(), steelGrade });
  const written = (material: Record<string, unknown>) => ({
    analysisMode: '2d', materials: [material], sections: [{ id: 1, profile: 'IPE 300' }],
    nodes: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 6, y: 0 }],
    elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }],
    supports: [{ id: 1, nodeId: 1, type: 'pinned' }, { id: 2, nodeId: 2, type: 'rollerX' }],
    loads: [],
  });

  it.each([
    ['iram-f24', 'F-24', 240],
    ['en-s275', 'S275', 275],
    ['astm-a36', 'Steel A36', 250],
  ] as const)('a generated beam in a project of %s is %s, fy %d MPa', (grade, name, fy) => {
    drafted('create_beam', { span: 6, q: -10 }, aids(grade));
    expect(steel()).toEqual([{ name, fy }]);
  });

  it.each([
    ['iram-f24', 'F-24', 240],
    ['en-s275', 'S275', 275],
    ['astm-a36', 'Steel A36', 250],
  ] as const)('a material written with its id alone in a project of %s is %s, fy %d MPa', (grade, name, fy) => {
    drafted('create_model', written({ id: 1 }), aids(grade));
    expect(steel()).toEqual([{ name, fy }]);
  });

  it.each([
    ['iram-f24', 'F-24', 240],
    ['en-s275', 'S275', 275],
  ] as const)('a space portal frame in a project of %s is %s too, fy %d MPa', (grade, name, fy) => {
    start('3d');
    const o = outcomeFromToolCall('create_portal_frame_3d', { interpretation: 'test', width: 6, depth: 4, height: 3 }, undefined, false, aids(grade));
    if (o?.kind !== 'snapshot') throw new Error(`no model: ${o?.kind}`);
    modelStore.restore(o.snapshot as unknown as ModelSnapshot);
    expect(steel()).toEqual([{ name, fy }]);
  });

  it('a material chosen by name stays the one chosen, whatever the project has', () => {
    drafted('create_model', written({ id: 1, grade: 'S355' }), aids('iram-f24'));
    expect(steel()).toEqual([{ name: 'S355', fy: 355 }]);
  });

  it('a material with a field it does not have is refused, and no model is drawn', () => {
    start();
    expect(() => outcomeFromToolCall('create_model', { interpretation: 'test', ...written({ id: 1, grade: 'S275', fy_mpa: 355 }) })).toThrow(/a material has no fy_mpa/);
  });

  it('also when it is given by its own modulus', () => {
    start();
    expect(() => outcomeFromToolCall('create_model', { interpretation: 'test', ...written({ id: 1, name: 'Acero', e: 200000, nu: 0.3, rho: 78.5, fy_mpa: 355 }) })).toThrow(/a material has no fy_mpa/);
  });
});

describe('a material or a section read back from the model is read again, with what the app wrote on it', () => {
  const beamOf = (material: Record<string, unknown>, section: Record<string, unknown>) => ({
    analysisMode: '2d',
    nodes: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 6, y: 0 }],
    elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: section.id, materialId: material.id }],
    materials: [material], sections: [section],
    supports: [{ id: 1, nodeId: 1, type: 'pinned' }, { id: 2, nodeId: 2, type: 'rollerX' }],
    loads: [],
  });
  /** The material and the section of a concrete beam, as the model keeps them. */
  function kept(): { material: Record<string, unknown>; section: Record<string, unknown> } {
    drafted('create_beam', { span: 6, q: -10, section: 'H.A. Rect 30x50 cm' });
    const snap = JSON.parse(JSON.stringify(modelStore.snapshot())) as { materials: Array<[number, Record<string, unknown>]>; sections: Array<[number, Record<string, unknown>]>; elements: Array<[number, { materialId: number; sectionId: number }]> };
    const member = snap.elements[0]![1];
    return { material: snap.materials.find(([id]) => id === member.materialId)![1], section: snap.sections.find(([id]) => id === member.sectionId)![1] };
  }

  it('the concrete of the model, with its grade, standard and region, and its section, with what it was built from', () => {
    const { material, section } = kept();
    expect(Object.keys(material)).toEqual(expect.arrayContaining(['gradeId', 'standard', 'region', 'fc']));
    expect(Object.keys(section)).toEqual(expect.arrayContaining(['rotation', 'built']));
    drafted('create_model', beamOf(material, section));
    const m = [...modelStore.materials.values()][0]! as { name: string; e: number; fc?: number };
    expect({ name: m.name, e: m.e, fc: m.fc }).toEqual({ name: material.name, e: material.e, fc: material.fc });
    const s = [...modelStore.sections.values()][0]! as { b?: number; h?: number; a: number };
    expect({ b: s.b, h: s.h }).toEqual({ b: 0.3, h: 0.5 });
    expect(s.a).toBeCloseTo(0.15, 9);
  });

  it('a section kept turned 90° comes back turned, where it used to come back straight', () => {
    const { material, section } = kept();
    drafted('create_model', beamOf(material, { ...section, rotation: 90 }));
    expect(([...modelStore.sections.values()][0]! as { rotation?: number }).rotation).toBe(90);
  });

  it('a field of neither kind is still refused, on the material and on the section', () => {
    const { material, section } = kept();
    start();
    expect(() => outcomeFromToolCall('create_model', { interpretation: 'test', ...beamOf({ ...material, fck: 30 }, section) })).toThrow(/a material has no fck/);
    expect(() => outcomeFromToolCall('create_model', { interpretation: 'test', ...beamOf(material, { ...section, heigth: 0.6 }) })).toThrow(/a section has no heigth/);
    expect(() => outcomeFromToolCall('create_model', { interpretation: 'test', ...beamOf(material, { id: 1, name: 'Tubo', a: 0.004, iy: 2e-5, iz: 2e-5, wall: 0.008 }) })).toThrow(/a section has no wall/);
  });

  it('a shape that is none of the known ones is refused by its name, not by the dimensions written with it', () => {
    const { material } = kept();
    start();
    const refusal = () => outcomeFromToolCall('create_model', { interpretation: 'test', ...beamOf(material, { id: 1, shape: 'hexagon', b: 0.2, h: 0.3 }) });
    expect(refusal).toThrow(/hexagon/);
    expect(refusal).not.toThrow(/a section has no/);
  });

  it('edit_model is given no stored object, and stays strict: a kept field written there is one it does not take', () => {
    drafted('create_beam', { span: 6, q: -10 });
    const current = JSON.parse(JSON.stringify(modelStore.snapshot())) as Record<string, unknown>;
    expect(() => outcomeFromToolCall('edit_model', { interpretation: 'test', changes: [{ do: 'add', what: 'material', data: { grade: 'S355', gradeId: 'en-s355' } }] }, current)).toThrow(/a material has no gradeId/);
  });
});

describe('a generator of space structures is not run in a plane workspace', () => {
  const ask = (mode: '2d' | '3d') => buildModel(CREDS, 'a request', 'en', mode, buildModelContext(modelStore as never), undefined, undefined, undefined, undefined, {});
  const SPACE = ['create_shed', 'create_structure', 'create_footbridge'] as const;

  it('2D is offered the roof truss and none of them; 3D is offered all', () => {
    const plane = toolDefinitions('2d', false).map((tool) => tool.name), space = toolDefinitions('3d', false).map((tool) => tool.name);
    expect(plane).toContain('create_roof_truss');
    expect(plane.filter((name) => (SPACE as readonly string[]).includes(name))).toEqual([]);
    expect(space).toEqual(expect.arrayContaining(['create_roof_truss', ...SPACE]));
  });

  it('the 2D request says so to the model', async () => {
    start('2d');
    const sent = answers([[said('Fine.')]]);
    await ask('2d');
    expect(sent[0]!.system).toContain('This workspace is 2D');
    expect(sent[0]!.system).toContain('their generators are not offered here');
    expect(sent[0]!.tools).toContain('create_roof_truss');
    expect(sent[0]!.tools.filter((name) => (SPACE as readonly string[]).includes(name))).toEqual([]);
  });

  it.each([
    ['create_shed', { span_m: 20, bay_m: 5, frames: 7, clear_height_m: 6 }],
    ['create_structure', { kind: 'dome', span_m: 20 }],
    ['create_footbridge', { span_m: 20 }],
  ] as const)('a call to %s in 2D is refused, sent back once saying it is a 3D model, and refused again', async (name, input) => {
    start('2d');
    const sent = answers([[called(name, input)]]);
    await expect(ask('2d')).rejects.toBeInstanceOf(AiToolCallError);
    expect(sent).toHaveLength(2);
    expect(sent[1]!.said).toContain('The assistant proposed a 3D model for a 2D one');
    expect(modelStore.nodes.size).toBe(0);
  });

  it('written as text it is not run either', async () => {
    start('2d');
    const sent = answers([[said('{"action":"create_shed","params":{"span_m":20,"bay_m":5,"frames":7,"clear_height_m":6},"interpretation":"a shed"}')]]);
    const r = await ask('2d').catch((e: unknown) => e);
    expect(sent.length).toBeGreaterThanOrEqual(1);
    expect((r as { generated?: unknown }).generated).toBeUndefined();
    expect(modelStore.nodes.size).toBe(0);
  });

  it('a call to create_roof_truss in 2D is the truss, to be placed in the plane', async () => {
    start('2d');
    answers([[called('create_roof_truss', { span_m: 12 })]]);
    const r = await ask('2d');
    expect(r.generated).toMatchObject({ generator: 'truss' });
  });

  it('3D still builds the shed', async () => {
    start('3d');
    answers([[called('create_shed', { span_m: 20, bay_m: 5, frames: 7, clear_height_m: 6 })]]);
    const r = await ask('3d');
    expect(r.generated).toMatchObject({ generator: 'shed' });
  });
});

describe('every generator offered in 2D leaves a model that solves in the plane it says', () => {
  const CASES: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
    ['create_beam', { span: 6, q: -10 }], ['create_beam', { span: 6, p_tip: -5 }], ['create_beam', { span: 6, q: -10, p_tip: -5 }],
    ['create_beam', { span: 6, q: -10, support_left: 'fixed', support_right: 'fixed' }], ['create_beam', { span: 6, q: -10, support_left: 'fixed', support_right: 'rollerX' }],
    ['create_beam', { span: 6 }],
    ['create_cantilever', { length: 3, q: -2 }], ['create_cantilever', { length: 3, p_tip: -5 }], ['create_cantilever', { length: 3 }],
    ['create_continuous_beam', { spans: [4, 5], q: -10 }], ['create_continuous_beam', { spans: [4, 5] }],
    ['create_portal_frame', { width: 6, height: 4, q_beam: -10 }], ['create_portal_frame', { width: 6, height: 4, h_lateral: 5 }],
    ['create_truss', { span: 8, height: 2 }], ['create_multi_story_frame', { n_bays: 1, n_floors: 1, bay_width: 5, floor_height: 3, q_beam: -5 }],
    ['create_roof_truss', { span_m: 12 }],
  ];

  it('the sixteen are all offered', () => {
    const offered = toolDefinitions('2d', false).map((tool) => tool.name);
    expect([...new Set(CASES.map(([name]) => name))].filter((name) => !offered.includes(name))).toEqual([]);
  });

  it.each(CASES)('%s %j', async (name, input) => {
    start('2d');
    uiStore.analysisPlane2D = undefined;
    const o = outcomeFromToolCall(name, { interpretation: 'test', ...input });
    if (o?.kind === 'generated') placeGenerated(o.spec, '2026-01-01T00:00:00Z');
    else if (o?.kind === 'snapshot') modelStore.restore(o.snapshot as unknown as ModelSnapshot);
    else throw new Error(`no model: ${o?.kind}`);
    expect(uiStore.analysisPlane2D).toBe('xy');
    const solved = await runGlobalSolve();
    expect(solved.ok ? '' : solved.error).toBe('');
  });
});

describe('the summary of a draft is written with the decimal mark of its language', () => {
  const summary = (name: string, input: Record<string, unknown>) => {
    start();
    const o = outcomeFromToolCall(name, { interpretation: '', ...input });
    if (o?.kind !== 'snapshot') throw new Error(`no model: ${o?.kind}`);
    return o.changeSummary ?? o.message;
  };

  it.each([
    ['en', '4.5', '-12.5'],
    ['es', '4,5', '-12,5'],
    ['pt', '4,5', '-12,5'],
    ['de', '4,5', '-12,5'],
  ] as const)('%s: a 4.5 m beam with 12.5 kN/m', async (code, span, q) => {
    await setLocale(code);
    const said = summary('create_beam', { span: 4.5, q: -12.5 });
    expect(said).toContain(`${span} m`);
    expect(said).toContain(`q = ${q} kN/m`);
    if (code !== 'en') expect(said).not.toMatch(/4\.5|12\.5/);
  });

  it('a load too small for four decimals is not written as zero', async () => {
    await setLocale('en');
    expect(summary('create_beam', { span: 6, q: -0.00001 })).toContain('q = -0.00001 kN/m');
    expect(summary('create_beam', { span: 6, q: -0.12345 })).toContain('q = -0.1235 kN/m');
  });

  it('es: a portal frame 6.25 m wide and 3.75 m high, and a cantilever with 2.5 kN at its tip', async () => {
    await setLocale('es');
    expect(summary('create_portal_frame', { width: 6.25, height: 3.75 })).toMatch(/6,25.*3,75/);
    expect(summary('create_cantilever', { length: 2.5, p_tip: -2.5 })).toContain('P = -2,5 kN');
  });

  it('whole numbers stay whole, with no grouping: 6000 m', async () => {
    await setLocale('es');
    expect(summary('create_beam', { span: 6000, q: -10 })).toContain('6000 m');
  });
});
