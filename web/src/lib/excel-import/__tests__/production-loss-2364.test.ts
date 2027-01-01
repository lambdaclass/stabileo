import * as XLSX from 'xlsx';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { featuresForMode } from '../../../../config/public-features.mjs';
import { modelStore, uiStore } from '../../store';
import { applyWorkbook, importExcelFile } from '../apply';
import { parseWorkbook } from '../parse';

const axes = { Axes: [['up', 'right', 'hand'], ['+Z', '+X', 'right']] };
const plane = { Nodes: [['id', 'x', 'z'], [1, 2, 3]] };
const space = { Nodes: [['id', 'x', 'y', 'z'], [1, 2, 3, 4]] };
const cases = { LoadCases: [['id', 'name', 'type'], [1, 'Dead', 'D']] };
const types = [
  { workspace: '2d', geometry: plane, loadType: 'nodal', support: 'fixed' },
  { workspace: '3d', geometry: space, loadType: 'nodal3d', support: 'fixed3d' },
  { workspace: 'pro', geometry: space, loadType: 'nodal3d', support: 'fixed3d' },
] as const;
const originalMode = uiStore.analysisMode;

beforeEach(() => {
  vi.stubGlobal('__PUBLIC_FEATURES__', featuresForMode('production'));
});

afterEach(() => {
  vi.unstubAllGlobals();
  modelStore.clear();
  uiStore.analysisMode = originalMode;
});

function priorModel(workspace: typeof types[number]['workspace']) {
  uiStore.analysisMode = workspace;
  modelStore.clear();
  modelStore.addNode(17, 21);
  return modelStore.snapshot();
}

async function importFile(sheets: Record<string, unknown[][]>) {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
  }
  return importExcelFile(new File([XLSX.write(book, { type: 'array', bookType: 'xlsx' })], 'model.xlsx'));
}

const supportComponents = ['kz', 'kx', 'ky', 'krx', 'kry', 'krz', 'dx', 'dy', 'dz', 'angle'] as const;
const invalidSupportCells = [
  ...supportComponents.flatMap(column => [
    { column, header: column, value: 'bad', row: 2, kind: 'malformed number' },
    { column, header: column + ' [s]', value: 5, row: 1, kind: 'incompatible unit' },
  ]),
  { column: 'kz', header: 'kz [kN/mm]', value: 1e308, row: 2, kind: 'nonfinite conversion' },
];

for (const [entry, install] of [['sheet arrays', applyWorkbook], ['XLSX file', importFile]] as const) {
  for (const { workspace, geometry } of types) {
    const flat = workspace === '2d';
    const type = flat ? 'spring' : 'spring3d';

    for (const { column, header, value, row, kind } of invalidSupportCells) {
      it(`#2364 ${entry} blocks ${kind} in declared ${workspace} support ${column}`, async () => {
        const before = priorModel(workspace);
        const other = column === 'kry' ? 'kx' : 'kry';
        const workbook = {
          ...geometry, ...axes,
          Supports: [['node', 'type', header, other], [1, type, value, 7]],
        };
        const problems = [expect.objectContaining({ sheet: 'Supports', row, column, blocking: true })];
        const out = await install(workbook);
        expect(out?.loaded).toEqual({ nodes: 0, elements: 0, sections: 0 });
        expect(out?.problems).toEqual(problems);
        expect(modelStore.snapshot()).toEqual(before);
        expect(parseWorkbook(workbook).problems).toEqual(problems);
      });
    }

    it(`${entry} installs valid declared ${workspace} stiffnesses and settlements`, async () => {
      for (const vertical of ['', 0, 5000] as const) {
        priorModel(workspace);
        const workbook = {
          ...geometry, ...axes,
          Supports: [
            ['node', 'type', 'kx [N/m]', 'kz [N/m]', 'kry [N·m/rad]', 'dx [mm]', 'dz [mm]', 'angle [deg]'],
            [1, type, 2000, vertical, 7000, -10, 0, 15],
          ],
        };
        const stiffness = vertical === '' ? {} : { [flat ? 'ky' : 'kz']: vertical / 1000 };
        const expected = { kx: 2, ...(flat ? { kz: 7 } : { kry: 7 }), ...stiffness, dx: -0.01, dz: 0, angle: 15 };
        const out = await install(workbook);
        expect(out?.problems).toEqual([]);
        expect(out?.loaded.nodes).toBe(1);
        expect(out?.model.supports).toEqual([{ id: 1, nodeId: 1, type, ...expected }]);
        expect([...modelStore.supports.values()]).toEqual([expect.objectContaining(expected)]);
      }
    });
  }

  it.each(types)(`known wrong result: #2364 ${entry} blocks malformed declared $workspace load components`, async ({ workspace, geometry, loadType }) => {
    const before = priorModel(workspace);
    const workbook = (header: string, value: unknown) => ({
      ...geometry, ...axes, ...cases,
      Loads: [['type', 'case', 'node', 'fx', header], [loadType, 1, 1, 2, value]],
    });
    for (const [header, invalid, row] of [['fz', 'bad', 2], ['fz [m]', -3, 1]] as const) {
      const sheets = workbook(header, invalid);
      const expected = [expect.objectContaining({ sheet: 'Loads', row, column: 'fz', blocking: true })];
      const out = await install(sheets);
      expect(out?.loaded).toEqual({ nodes: 0, elements: 0, sections: 0 });
      expect(out?.problems).toEqual(expected);
      expect(modelStore.snapshot()).toEqual(before);
      expect(parseWorkbook(sheets).problems).toEqual(expected);
    }
    for (const [value, expected] of [['', 0], [0, 0], [-3000, -3], [3000, 3]] as const) {
      const out = await install(workbook('fz [N]', value));
      expect(out?.problems).toEqual([]);
      expect(out?.loaded.nodes).toBe(1);
      expect(modelStore.loads).toEqual([{ type: loadType, data: expect.objectContaining({ fx: 2, fz: expected }) }]);
    }
  });

  it.each(types)(`known wrong result: #2364 ${entry} rejects duplicate physical load headers for $workspace`, async ({ workspace, geometry, loadType }) => {
    const before = priorModel(workspace);
    const workbook = (...components: [string, number][]) => ({
      ...geometry, ...axes, ...cases,
      Loads: [['type', 'case', 'node', 'fz', ...components.map(([header]) => header)], [loadType, 1, 1, -3, ...components.map(([, value]) => value)]],
    });
    const duplicate = workbook(['fy', 5], [' FY [N] ', 0]);
    const out = await install(duplicate);
    expect(out?.loaded).toEqual({ nodes: 0, elements: 0, sections: 0 });
    expect(out?.problems).toEqual([expect.objectContaining({ sheet: 'Loads', row: 1, column: 'fy', blocking: true })]);
    expect(modelStore.snapshot()).toEqual(before);
    expect(parseWorkbook(duplicate).model.loads).toEqual([]);

    const fy = workspace === '2d' ? 0 : 5;
    const accepted = await install(workbook([' FY [N] ', fy * 1000]));
    expect(accepted?.problems).toEqual([]);
    expect(accepted?.loaded.nodes).toBe(1);
    const components = workspace === '2d' ? { fx: 0, fz: -3, my: 0 } : { fx: 0, fy, fz: -3, mx: 0, my: 0, mz: 0 };
    expect(accepted?.model.loads).toEqual([{ type: loadType, data: { id: 1, caseId: 1, nodeId: 1, ...components } }]);
    expect(modelStore.loads).toEqual([{ type: loadType, data: expect.objectContaining(components) }]);
  });

  it.each(types)(`known wrong result: #2364 ${entry} rejects duplicate prescribed rotation headers for $workspace`, async ({ workspace, geometry, support }) => {
    for (const declaration of [{}, axes]) {
      const before = priorModel(workspace);
      const duplicate = {
        ...geometry, ...declaration,
        Supports: [['node', 'type', 'dry [deg]', ' DRY [rad] '], [1, support, -180, 0]],
      };
      const out = await install(duplicate);
      expect(out?.loaded).toEqual({ nodes: 0, elements: 0, sections: 0 });
      expect(out?.problems).toEqual([expect.objectContaining({ sheet: 'Supports', row: 1, column: 'dry', blocking: true })]);
      expect(modelStore.snapshot()).toEqual(before);
      expect(parseWorkbook(duplicate).model.supports).toEqual([]);

      const accepted = await install({ ...geometry, ...declaration, Supports: [['node', 'type', 'dry [deg]'], [1, support, -180]] });
      expect(accepted?.problems).toEqual([]);
      expect(accepted?.loaded.nodes).toBe(1);
      expect([...modelStore.supports.values()]).toEqual([expect.objectContaining({ dry: -Math.PI })]);
    }
  });

  const loadSheets = [
    ['LoadData', [['load', 'case', 'type', 'node', 'member', 'shell', 'field', 'value', 'unit'], [1, 1, 'nodal', 1, '', '', 'fz', -3, 'kN']]],
    ['SelfWeight', [['source', 'case', 'direction', 'factor', 'scope'], ['case', 1, 'Z', -2, 'all']]],
  ] as const;
  for (const [sheet, data] of loadSheets) {
    it.each(types)(`known wrong result: #2364 ${entry} refuses shadowed ${sheet} in $workspace`, async ({ workspace, geometry }) => {
      const before = priorModel(workspace);
      const rows = data.map(row => [...row]);
      const headerOnly = rows.slice(0, 1);
      const alias = ' ' + sheet.toLowerCase() + ' ';
      for (const sheets of [
        { [sheet]: headerOnly, [alias]: rows },
        { [alias]: headerOnly, [sheet]: rows },
        { [sheet]: rows, [alias]: headerOnly },
        { [sheet]: headerOnly, [alias]: headerOnly },
      ]) {
        const workbook = { ...geometry, ...cases, ...sheets };
        const out = await install(workbook);
        expect(out?.loaded).toEqual({ nodes: 0, elements: 0, sections: 0 });
        expect(out?.problems).toEqual([expect.objectContaining({ sheet, row: 1, blocking: true })]);
        expect(modelStore.snapshot()).toEqual(before);
        expect(parseWorkbook(workbook).model.nodes).toEqual([]);
      }

      const base = { ...geometry, ...cases };
      vi.stubGlobal('__PUBLIC_FEATURES__', { ...featuresForMode('production'), globalAxes: false });
      const disabled = await install({ ...base, [alias]: rows });
      expect(disabled?.loaded.nodes).toBe(0);
      expect(disabled?.problems).toEqual([expect.objectContaining({ sheet, row: 2 })]);
      expect(modelStore.snapshot()).toEqual(before);

      const accepted = await install({ ...base, [alias]: headerOnly });
      expect(accepted?.problems).toEqual([]);
      expect(accepted?.loaded.nodes).toBe(1);
    });
  }
}
