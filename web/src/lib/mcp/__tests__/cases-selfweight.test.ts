/**
 * Which case a key names, and where the self-weight goes: the same rule for the static solve,
 * P-Delta, buckling, the report and the notes, and no ambiguous key ever picked silently.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { session, STEEL } from './helpers';

let root: string;
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'stabileo-mcp-cases-'))); process.env.STABILEO_MCP_DIR = root; });
afterEach(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });

const beam = (cases: Array<Record<string, unknown>>, loads: Array<Record<string, unknown>>) => ({
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 3, y: 0, z: 0 }, { id: 3, x: 6, y: 0, z: 0 }],
  elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })),
  materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }],
  supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 3, type: 'fixed3d' }],
  load_cases: cases, loads,
});
const column = (cases: Array<Record<string, unknown>>, loads: Array<Record<string, unknown>>) => ({
  nodes: Array.from({ length: 5 }, (_, i) => ({ id: i + 1, x: 0, y: 0, z: i })),
  elements: [1, 2, 3, 4].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })),
  materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
  supports: [{ nodeId: 1, type: 'fixed3d' }],
  load_cases: cases, loads,
});
const top = (caseId: number, fz: number) => ({ type: 'nodal3d', data: { nodeId: 5, fz, caseId } });
const nodal = (caseId: number, fz: number) => ({ type: 'nodal3d', data: { nodeId: 2, fz, caseId } });
const fzOf = (s: any, name: string) => s.cases.find((c: any) => c.name === name).reactions_sum_kN.fz;

describe('self-weight: one rule, the app\'s, for every analysis', () => {
  it('two dead-load cases: only the first carries it, and the answer says so', async () => {
    const { call } = session();
    await call('create_model', beam([{ id: 1, name: 'D1', type: 'D' }, { id: 2, name: 'D2', type: 'D' }, { id: 3, name: 'L', type: 'L' }], [nodal(2, -1), nodal(3, -10)]));
    const off = await call('solve', { self_weight: false });
    const on = await call('solve', { self_weight: true });
    const w = fzOf(on, 'D1');
    expect(fzOf(off, 'D1')).toBe(0);
    expect(w).toBeGreaterThan(2);
    expect(fzOf(on, 'D2')).toBeCloseTo(1, 9);
    expect(fzOf(on, 'L')).toBeCloseTo(10, 9);
    expect(on.self_weight.in_cases).toEqual(['1 "D1"']);
    expect(on.self_weight_warning).toMatch(/Only the first dead-load case carries the self-weight; 2 "D2" does not/);
  });

  it('no dead-load case: the first case carries it, whatever its type, with a warning; never "not applied"', async () => {
    const { call } = session();
    await call('create_model', beam([{ id: 1, name: 'L', type: 'L' }, { id: 2, name: 'W', type: 'W' }], [nodal(1, -10), { type: 'nodal3d', data: { nodeId: 2, fx: -1, caseId: 2 } }]));
    const s = await call('solve', { self_weight: true });
    expect(fzOf(s, 'L')).toBeGreaterThan(12);
    expect(fzOf(s, 'W')).toBeCloseTo(0, 9);
    expect(s.self_weight.in_cases).toEqual(['1 "L"']);
    expect(s.self_weight_warning).toMatch(/no dead-load \(D\) case, so the self-weight goes in case 1 "L" \(L\)/);
  });

  it('P-Delta reads the same loads as the static solve: its linear step equals the static displacement, with or without a D case', async () => {
    for (const cases of [[{ id: 1, name: 'L', type: 'L' }, { id: 2, name: 'W', type: 'W' }], [{ id: 1, name: 'D1', type: 'D' }, { id: 2, name: 'D2', type: 'D' }]]) {
      const { call } = session();
      await call('create_model', beam(cases, [nodal(1, -10), nodal(2, -5)]));
      await call('solve', { self_weight: true });
      for (const name of [cases[0]!.name, cases[1]!.name] as string[]) {
        const p = await call('pdelta', { case: name });
        const node = p.largest_displacement.node;
        const n = await call('node_results', { nodes: [node], case: name });
        expect(p.largest_displacement.linear.uz_mm, `${cases[0]!.type} ${name}`).toBeCloseTo(n.result.displacements[0].uz_mm, 4);
        expect(p.self_weight).toEqual((await call('solve')).self_weight);
      }
    }
  });

  it('buckling of a second dead-load case without loads has nothing to analyse, as its static result is empty', async () => {
    const { call, refusal } = session();
    await call('create_model', column([{ id: 1, name: 'D1', type: 'D' }, { id: 2, name: 'D2', type: 'D' }], [top(1, -10)]));
    await call('solve', { self_weight: true });
    expect(await refusal('buckling', { case: 'D2' })).toMatch(/carries no load/);
    const b = await call('buckling', { case: 'D1', modes: 1 });
    expect(b.self_weight.in_cases).toEqual(['1 "D1"']);
  });

  it('a project file\'s own choice (self-weight off, or in a chosen case) is kept on import and in the bundle', async () => {
    const a = session();
    await a.call('create_model', beam([{ id: 1, name: 'D', type: 'D' }, { id: 2, name: 'Extra', type: 'L' }], [nodal(1, -10)]));
    const out = await a.call('export_model', { format: 'ded', file: 'p.ded' });
    const ded = JSON.parse(readFileSync(join(root, out.saved), 'utf8'));
    writeFileSync(join(root, 'chosen.ded'), JSON.stringify({ ...ded, includeSelfWeight: true, selfWeightCaseId: 2 }));
    writeFileSync(join(root, 'off.ded'), JSON.stringify({ ...ded, includeSelfWeight: false, selfWeightCaseId: null }));
    const b = session();
    await b.call('import_model', { file: 'chosen.ded' });
    const s = await b.call('solve');
    expect(s.self_weight.in_cases).toEqual(['2 "Extra"']);
    expect(s.self_weight.rule).toMatch(/project file chose/);
    expect(fzOf(s, 'D')).toBeCloseTo(10, 9);
    expect(fzOf(s, 'Extra')).toBeGreaterThan(2);
    const bundle = await b.call('export_bundle', { file: 'chosen.json' });
    const r = await session().call('replay_bundle', { file: bundle.saved });
    expect(r.identical).toBe(true);
    const back = await b.call('export_model', { format: 'ded', file: 'again.ded' });
    expect(JSON.parse(readFileSync(join(root, back.saved), 'utf8')).selfWeightCaseId).toBe(2);
    const c = session();
    await c.call('import_model', { file: 'off.ded' });
    const o = await c.call('solve');
    expect(o.self_weight).toBe(false);
    expect(fzOf(o, 'D')).toBeCloseTo(10, 9);
  });
});

describe('a key that names more than one thing is refused, never picked', () => {
  const three = () => beam([{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'L', type: 'D' }, { id: 3, name: 'Snow', type: 'L' }], [nodal(1, -1), nodal(2, -2), nodal(3, -3)]);

  it('a name of one case and the type of another; a type two cases share; an id and a name', async () => {
    const { call, refusal } = session();
    await call('create_model', three());
    await call('solve', { self_weight: false });
    expect(await refusal('node_results', { nodes: [1], case: 'D' })).toMatch(/names more than one load case \(a type several share\)/);
    expect(await refusal('node_results', { nodes: [1], case: 'l' })).toMatch(/names more than one load case \(a name, a type\)/);
    expect((await call('node_results', { nodes: [1], case: ' Snow ' })).result_of).toBe('case 3 "Snow"');
    expect((await call('node_results', { nodes: [1], case: 'snow' })).result_of).toBe('case 3 "Snow"');
    expect((await call('node_results', { nodes: [1], case: 2 })).result_of).toBe('case 2 "L"');
    expect(await refusal('set_combinations', { combinations: [{ name: 'U', factors: { D: 1.2 } }] })).toMatch(/names more than one/);
  });

  it('an imported project with names that differ only in capitals, a number for a name and two combinations of one name', async () => {
    const a = session();
    await a.call('create_model', beam([{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }, { id: 3, name: 'Wind', type: 'W' }], [nodal(1, -1), nodal(2, -2), nodal(3, -3)]));
    await a.call('set_combinations', { combinations: [{ name: 'ULS', factors: { Dead: 1.2, Live: 1.6 } }, { name: 'SLS', factors: { Dead: 1, Live: 1 } }] });
    const out = await a.call('export_model', { format: 'ded', file: 'p.ded' });
    const ded = JSON.parse(readFileSync(join(root, out.saved), 'utf8'));
    ded.snapshot.loadCases = [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'dead ', type: 'L' }, { id: 3, name: '1', type: 'W' }];
    ded.snapshot.combinations = [{ ...ded.snapshot.combinations[0], name: 'ULS' }, { ...ded.snapshot.combinations[1], name: 'uls' }];
    writeFileSync(join(root, 'messy.ded'), JSON.stringify(ded));
    const { call, refusal } = session();
    await call('import_model', { file: 'messy.ded' });
    await call('solve', { self_weight: false });
    expect(await refusal('node_results', { nodes: [1], case: 'dead' })).toMatch(/names more than one load case \(several names\)/);
    expect(await refusal('node_results', { nodes: [1], case: '1' })).toMatch(/names more than one load case \(an id, a name\)/);
    expect((await call('node_results', { nodes: [1], case: 3 })).result_of).toBe('case 3 "1"');
    expect(await refusal('node_results', { nodes: [1], combination: 'ULS' })).toMatch(/names more than one combination/);
    expect((await call('node_results', { nodes: [1], combination: 2 })).result_of).toBe('combination 2 "uls"');
    const v = await call('verify_result', { claims: [{ quantity: 'reaction', node: 1, component: 'fz', combination: 'uls', value: 1 }] });
    expect(v.checks[0].verdict).toBe('error');
    expect(v.checks[0].error).toMatch(/names more than one combination/);
    const other = await call('copy_model', {});
    const cmp = await call('compare_models', { a: 'm1', b: other.model });
    const rows = JSON.stringify(cmp);
    expect(rows).toMatch(/more than one has this name/);
  });

  it('a key that is a combination\'s name and a case\'s name is refused where either is accepted', async () => {
    const { call, refusal } = session();
    await call('create_model', column([{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }], [top(1, -1), top(2, -2)]));
    await call('set_combinations', { combinations: [{ name: 'Live', factors: { Dead: 1.2, Live: 1.6 } }, { name: 'Gravity', factors: { Dead: 1, Live: 1 } }] });
    expect(await refusal('report', { file: 'r.pdf', include: ['buckling'], buckling_combination: 'Live' })).toMatch(/names both a combination and a load case/);
    const ok = await call('report', { file: 'r1.pdf', include: ['buckling'], buckling_combination: 'Gravity' });
    expect(ok.saved).toMatch(/r1\.pdf$/);
    expect((await call('node_results', { nodes: [1], combination: 'Live' })).result_of).toBe('combination 1 "Live"');
    expect((await call('node_results', { nodes: [1], case: 'Live' })).result_of).toBe('case 2 "Live"');
  });

  it('a load without a case goes in the only case; with several cases the call must say which', async () => {
    const one = session();
    await one.call('create_model', beam([{ id: 1, name: 'Dead', type: 'D' }], [nodal(1, -1)]));
    await one.call('edit_model', { add_nodal_loads: [{ node: 2, fz: -5 }] });
    expect(fzOf(await one.call('solve', { self_weight: false }), 'Dead')).toBeCloseTo(6, 9);
    const two = session();
    await two.call('create_model', beam([{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }], [nodal(1, -1)]));
    expect(await two.refusal('edit_model', { add_nodal_loads: [{ node: 2, fz: -5 }] })).toMatch(/Say which load case/);
    expect(await two.refusal('edit_model', { add_member_loads: [{ members: [1], qz: -5 }] })).toMatch(/Say which load case/);
  });
});
