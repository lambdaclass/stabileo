import { afterEach, beforeAll, expect, it } from 'vitest';
import { modelStore, uiStore } from '../../store';
import { t } from '../../i18n';
import { axesStore } from '../../axes/axes.svelte';
import { allChoices, planeSigns } from '../../axes/frame';
import { initSolver, solve, solve3D, solvePDelta, solvePDelta3D } from '../../engine/wasm-solver';
import { currentWorkbookSheets } from '../../store/project-workbook';
import { parseWorkbook } from '../../excel-import/parse';
import { applyWorkbook } from '../../excel-import/apply';
import { buildSolverInput2D, buildSolverInput3D } from '../../engine/solver-service';

beforeAll(async () => { await initSolver(); });
afterEach(() => { modelStore.clear(); axesStore.reset(); });

for (const space of [false, true]) it('known wrong result: #2259 LoadData round trips physical forces and moments in ' + (space ? '3D' : '2D'), () => {
  uiStore.analysisMode = space ? 'pro' : '2d';
  uiStore.includeSelfWeight = false;
  modelStore.clear();
  const a = modelStore.addNode(0, 0, ...(space ? [0] : [])), b = modelStore.addNode(4, 2, ...(space ? [3] : []));
  const e = modelStore.addElement(a, b);
  modelStore.addSupport(a, space ? 'fixed3d' : 'fixed');
  if (space) {
    modelStore.addNodalLoad3D(b, 5, 2, -1, 3, -7, 11);
    modelStore.addDistributedLoad3D(e, 2, 3, -5, -7, undefined, undefined, undefined, { frame: 'global', qXI: 11, qXJ: 13 });
    modelStore.addDistributedLoad3D(e, -2, 3, 5, -7);
    modelStore.addDistributedLoad3D(e, 2, 3, 5, -7, 0.5, 1.5, 1, { frame: 'projected', qXI: 1, qXJ: 2 });
  } else {
    modelStore.addNodalLoad(b, 5, -7, 11);
    modelStore.addDistributedLoad(e, -5, -7, 30, true);
    modelStore.addDistributedLoad(e, 2, 3, -30, false, 1, 0.5, 1.5);
    modelStore.addPointLoadOnElement(e, 1, -3, { isGlobal: true, angle: -30, my: 7 });
  }
  modelStore.addThermalLoad(e, 2, 3, 1);
  const original = JSON.parse(JSON.stringify(modelStore.loads));
  const build = () => space ? buildSolverInput3D(modelStore.model, false)!.loads : buildSolverInput2D(modelStore.model, false)!.loads;
  const expected = build();
  const analyze = () => {
    const input = space ? buildSolverInput3D(modelStore.model, false)! : buildSolverInput2D(modelStore.model, false)!;
    const linear = space ? solve3D(input as never) : solve(input as never);
    const nonlinear = space ? solvePDelta3D(input as never) : solvePDelta(input as never);
    expect(linear.displacements.length).toBeGreaterThan(0);
    expect(nonlinear.converged).toBe(true);
    return [linear, nonlinear].map(r => ({ displacements: r.displacements, reactions: r.reactions, elementForces: r.elementForces }));
  };
  const answers = analyze();
  for (const choice of allChoices()) {
    axesStore.choice = choice;
    const sheets = Object.fromEntries(currentWorkbookSheets(2, { results: false }).map(s => [s.name, s.rows as unknown[][]]));
    const parsed = parseWorkbook(sheets);
    expect(parsed.unknownSheets).not.toContain('LoadData');
    expect(parsed.problems.filter(p => p.sheet === 'LoadData')).toEqual([]);
    expect(parsed.model.loads).toEqual(original);
    applyWorkbook(sheets);
    expect(build()).toEqual(expected);
    expect(analyze()).toEqual(answers);
  }
});

it('LoadData refuses malformed loads as a whole and preserves a valid zero load', () => {
  uiStore.analysisMode = 'pro'; modelStore.clear(); axesStore.reset();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(1, 2, 3);
  modelStore.addElement(a, b);
  modelStore.addNodalLoad3D(b, 0, 0, 0, 0, 0, 0, 1);
  const sheets = Object.fromEntries(currentWorkbookSheets(2, { results: false }).map(s => [s.name, s.rows as unknown[][]]));
  const original = sheets.LoadData!;
  const copy = () => original.map(row => [...row]);
  const check = (rows: unknown[][]) => parseWorkbook({ ...sheets, LoadData: rows });
  expect(check(original).problems.filter(p => p.sheet === 'LoadData')).toEqual([]);
  expect(check(original).model.loads).toEqual(modelStore.loads);
  for (const mutation of [
    (r: unknown[][]) => { r.push([...r[1]!]); },
    (r: unknown[][]) => { r.splice(1, 1); },
    (r: unknown[][]) => { r[1]![7] = 'bad'; },
    (r: unknown[][]) => { r[1]![7] = Infinity; },
    (r: unknown[][]) => { r[1]![8] = 'm'; },
    (r: unknown[][]) => { r[1]![8] = ''; },
    (r: unknown[][]) => { r[1]![6] = 'unexpected'; },
    (r: unknown[][]) => { r[1]![2] = 'pointOnElement3d'; },
    ...['constructor', '__proto__', 'toString'].map(type => (r: unknown[][]) => { r[1]![2] = type; }),
    (r: unknown[][]) => { r[1]![3] = 999; },
    (r: unknown[][]) => { r[1]![1] = 999; },
    (r: unknown[][]) => { r[1]![0] = 0; },
    (r: unknown[][]) => { r[1]![0] = -1; },
    (r: unknown[][]) => { r[1]![0] = Number.MAX_SAFE_INTEGER + 1; },
    (r: unknown[][]) => { r[0]![0] = 'case'; },
  ]) {
    const rows = copy(); mutation(rows);
    const parsed = check(rows);
    expect(parsed.problems.some(p => p.sheet === 'LoadData')).toBe(true);
    expect(parsed.model.loads).toEqual([]);
  }
  for (const id of [1, Number.MAX_SAFE_INTEGER]) {
    const rows = copy(); rows.slice(1).forEach(r => { r[0] = id; });
    expect(check(rows).model.loads[0]!.data.id).toBe(id);
    expect(check(rows).problems.filter(p => p.sheet === 'LoadData')).toEqual([]);
  }
  const units = copy(); units[1]![7] = 2000; units[1]![8] = 'N';
  expect(check(units).model.loads[0]!.data.fx).toBe(2);
  const both = parseWorkbook({ ...sheets, Loads: [['type'], ['nodal3d']] });
  expect(both.problems.some(p => p.sheet === 'LoadData')).toBe(true);
  expect(both.model.loads).toEqual([]);
});

it('a framed 2D workbook keeps the empty depth column and round trips independent plane spring stiffnesses', () => {
  uiStore.analysisMode = '2d';
  modelStore.clear();
  const node = modelStore.addNode(2, 3, 0);
  modelStore.addSupport(node, 'spring', { kx: 13, ky: 17, kz: 19 }, { dx: 0.002, dz: -0.003, dry: 0.004 });
  const original = [...modelStore.supports.values()][0]!;
  for (const choice of allChoices()) {
    axesStore.choice = choice;
    if (axesStore.frame.identity) continue;
    const sheets = Object.fromEntries(currentWorkbookSheets(2, { results: false }).map(s => [s.name, s.rows as unknown[][]]));
    const plane = planeSigns(axesStore.frame);
    const depth = sheets.Nodes![0]!.indexOf(`${plane.n.toLowerCase()} [m]`);
    expect(sheets.Nodes![1]![depth]).toBe('');
    const result = parseWorkbook(sheets);
    expect(result.model.nodes[0]).toMatchObject({ x: 2, y: 3, z: 0 });
    expect(result.model.supports[0]).toMatchObject({
      type: 'spring', kx: original.kx, ky: original.ky, kz: original.kz,
      dx: original.dx, dz: original.dz, dry: original.dry,
    });
  }
});

it.each([undefined, false, true])('round trips the material selection and signed coefficients with userDefined=%s', userDefined => {
  modelStore.clear();
  const a = modelStore.addNode(0, 0), b = modelStore.addNode(4, 0);
  const member = modelStore.addElement(a, b);
  for (const alpha of [undefined, -0.000999999, -5e-6, 0, 7e-6, 0.000999999]) {
    const material = modelStore.addMaterial({ name: 'Specimen', e: 173219, nu: 0.27, rho: 76, gradeId: 'iram-f36', userDefined, alpha });
    modelStore.updateElementMaterial(member, material);
    const sheets = Object.fromEntries(currentWorkbookSheets(2, { results: false }).map(s => [s.name, s.rows]));
    modelStore.clear();
    expect(modelStore.elements.has(member)).toBe(false);
    expect(applyWorkbook(sheets).problems).toEqual([]);
    const saved = modelStore.materials.get(modelStore.elements.get(member)!.materialId)!;
    expect([saved.gradeId, saved.userDefined, saved.alpha]).toEqual(['iram-f36', userDefined, alpha]);
  }
});

it.each([-0.001, 0.001, 'bad'])('refuses an invalid workbook coefficient %s before replacing the model', alpha => {
  modelStore.clear();
  const node = modelStore.addNode(7, 11);
  const sheets = { Nodes: [['id', 'x', 'y', 'z'], [1, 0, '', 0]],
    Materials: [['id', 'name', 'E', 'nu', 'alpha [1/°C]'], [1, 'Test', 173219, 0.27, alpha]] };
  const problems = applyWorkbook(sheets).problems;
  expect(problems).toContainEqual(expect.objectContaining({ sheet: 'Materials', column: 'alpha', blocking: true }));
  if (typeof alpha === 'number') expect(problems.find(p => p.column === 'alpha')?.message).toContain(t('materials.workbookAlphaInvalid'));
  expect(modelStore.nodes.get(node)?.x).toBe(7);
});

for (const space of [false, true]) it('reopening a workbook preserves free thermal extension in ' + (space ? '3D' : '2D'), () => {
  uiStore.analysisMode = space ? 'pro' : '2d';
  modelStore.clear();
  const start = modelStore.addNode(0, 0, 0), end = modelStore.addNode(4, 0, 0);
  const member = modelStore.addElement(start, end);
  modelStore.addSupport(start, space ? 'fixed3d' : 'fixed');
  const material = modelStore.addMaterial({ name: 'Measured specimen', e: 70000, nu: 0.2, rho: 25, alpha: 9e-6 });
  modelStore.updateElementMaterial(member, material);
  modelStore.addThermalLoad(member, 20);
  const sheets = Object.fromEntries(currentWorkbookSheets(2, { results: false }).map(s => [s.name, s.rows]));
  modelStore.clear();
  expect(modelStore.elements.has(member)).toBe(false);
  expect(applyWorkbook(sheets).problems).toEqual([]);
  const solveBar = () => {
    if (space) {
      const input = buildSolverInput3D(modelStore.model, false)!;
      return [solve3D(input), solvePDelta3D(input)] as const;
    }
    const input = buildSolverInput2D(modelStore.model, false)!;
    return [solve(input), solvePDelta(input)] as const;
  };
  const [linear, nonlinear] = solveBar();
  expect(nonlinear.converged).toBe(true);
  for (const r of [linear, nonlinear.results] as Array<typeof linear>) {
    expect(r.displacements.find(d => d.nodeId === end)!.ux).toBeCloseTo(9e-6 * 20 * 4, 12);
  }
});

it('refuses an unknown grade at its workbook cell before applying the model', () => {
  modelStore.clear();
  const node = modelStore.addNode(7, 11);
  const { problems } = applyWorkbook({ Nodes: [['id','x','y','z'], [1,0,'',0]],
    Materials: [['id','name','E','nu','gradeId'], [1,'Test',173219,0.27,'unlisted-grade']] });
  expect(problems).toContainEqual(expect.objectContaining({ sheet: 'Materials', column: 'gradeId', row: 2, blocking: true }));
  expect(modelStore.nodes.get(node)?.x).toBe(7);
});

it.each(['2d', 'pro'] as const)('known wrong result: #2491 workbook preserves governing detailing inputs in %s', async mode => {
  const { resolveAggregate, resolveSpacingMargin } = await import('../../store/detailing-project-inputs');
  uiStore.analysisMode = mode;
  modelStore.clear();
  const member = modelStore.addElement(modelStore.addNode(0, 0), modelStore.addNode(4, 0));
  const id = modelStore.addMaterial({ name: 'Batch', e: 30000, nu: 0.2, rho: 25, maxAggregateSizeMm: 42, spacingMarginMm: 6 });
  modelStore.updateElementMaterial(member, id);
  const sheets = Object.fromEntries(currentWorkbookSheets(2, { results: false }).map(s => [s.name, s.rows]));
  modelStore.clear();
  expect(applyWorkbook(sheets).problems).toEqual([]);
  expect(modelStore.materials.get(modelStore.elements.get(member)!.materialId)).toMatchObject({ maxAggregateSizeMm: 42, spacingMarginMm: 6 });
  expect(resolveAggregate()).toBe(42);
  const { minClearSpacingInLayer } = await import('../../codes/cirsoc201/spacing');
  const rule = minClearSpacingInLayer('2025', { barDiameterMm: 12, maxAggregateSizeMm: resolveAggregate() });
  expect(rule.governedBy).toBe('aggregate');
  expect(rule.minClear).toBeCloseTo(4 * 42 / 3 / 1000, 12);
  expect(resolveSpacingMargin()).toBe(6 / 1000);
});

it('refuses a mistyped material provenance at the cell before replacing the model', () => {
  modelStore.clear();
  const node = modelStore.addNode(7, 11);
  const { problems } = applyWorkbook({ Nodes: [['id','x','y','z'], [1,0,'',0]],
    Materials: [['id','name','E','nu','userDefined'], [1,'Test',173219,0.27,'yes']] });
  expect(problems).toContainEqual(expect.objectContaining({ sheet: 'Materials', column: 'userDefined', row: 2, blocking: true }));
  expect(modelStore.nodes.get(node)?.x).toBe(7);
});

it('blocks an otherwise valid alpha expressed per Fahrenheit degree before replacing the model', () => {
  modelStore.clear();
  const node = modelStore.addNode(7, 11);
  const sheets = { Nodes: [['id', 'x', 'y', 'z'], [1, 0, '', 0]],
    Materials: [['id', 'name', 'E', 'nu', 'alpha [1/°F]'], [1, 'Test', 173219, 0.27, 0.00001]] };
  expect(applyWorkbook(sheets).problems).toContainEqual(expect.objectContaining({
    sheet: 'Materials', column: 'alpha', blocking: true, message: expect.stringContaining('1/°C'),
  }));
  expect(modelStore.nodes.get(node)?.x).toBe(7);
});

it.each(['2d', 'pro'] as const)('review #2491 preserves the ultimate strength used by the reopened %s material editor', async mode => {
  const { customMaterialForm, readCustomMaterial, saveCustomMaterial } = await import('../../material/custom-material');
  modelStore.clear();
  uiStore.analysisMode = mode;
  const a = modelStore.addNode(0, 0), b = modelStore.addNode(4, 0);
  modelStore.addElement(a, b);
  modelStore.addSupport(a, 'fixed');
  modelStore.addMaterial({ name: 'Test', userDefined: true, e: 200000, nu: 0.3, rho: 78, fy: 300, fu: 410 });
  const sheets = Object.fromEntries(currentWorkbookSheets(2, { results: false }).map(s => [s.name, s.rows as unknown[][]]));
  modelStore.clear();
  expect(applyWorkbook(sheets).problems).toEqual([]);
  expect(sheets.Materials![0]).toContain('fu [MPa]');
  expect(parseWorkbook(sheets).model.materials.find(m => m.name === 'Test')?.fu).toBe(410);
  const reopened = [...modelStore.materials.values()].find(m => m.name === 'Test')!;
  expect(reopened.fu).toBe(410);
  for (const fy of [409, 410, 411]) {
    expect.soft(readCustomMaterial({ ...customMaterialForm(reopened), fy }, reopened).ok).toBe(fy <= 410);
    const edit = () => saveCustomMaterial({ ...reopened, kind: 'custom', fy }, reopened.id);
    if (fy > 410) expect(edit).toThrow();
    else edit();
  }
  expect(modelStore.materials.get(reopened.id)).toMatchObject({ fy: 410, fu: 410 });
});

it.skip.each(['2d', 'pro'] as const)('known wrong result: #2491 blocks a contradictory workbook strength before replacing the %s model', mode => {
  modelStore.clear();
  uiStore.analysisMode = mode;
  const keep = modelStore.addNode(7, 0);
  for (const fy of [409, 410, 411]) {
    const sheets = { Materials: [['id','name','e','nu','fy','fu'], [1,'Ungraded',200000,0.3,fy,410]],
      Nodes: [['id','x','y'], [3,0,0], [4,2,0]] };
    const parsed = parseWorkbook(sheets);
    const error = { sheet: 'Materials', row: 2, column: 'fy', blocking: true };
    if (fy > 410) {
      expect(applyWorkbook(sheets).problems).toContainEqual(expect.objectContaining(error));
      expect(modelStore.nodes.get(keep)?.x).toBe(7);
    } else {
      expect(parsed.problems).not.toContainEqual(expect.objectContaining(error));
      expect(parsed.model.materials[0]).toMatchObject({ fy, fu: 410 });
    }
  }
});
