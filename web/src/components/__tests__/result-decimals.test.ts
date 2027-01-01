import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ResultsTable from '../tables/ResultsTable.svelte';
import UnitRow from '../shell/UnitRow.svelte';
import ProShellFacesTable from '../pro/ProShellFacesTable.svelte';
import PlateResults from '../pro/plates/PlateResults.svelte';
import { modelStore, resultsStore, uiStore } from '../../lib/store';
import { exportResultsCSV } from '../../lib/store/file';
import { applyPlateMeshes, createPlate, planPlateMesh } from '../../lib/store/physical-plates';
import { projectSetup } from '../../lib/store/project-setup.svelte';
import { fmtShell, toShell } from '../../lib/store/display-units.svelte';
import { resultsTableView } from '../../lib/store/results-table-view.svelte';
import { MAX_DECIMALS } from '../../lib/model/project-setup';
import type { UnitPreset } from '../../lib/utils/unit-choice';
import type { Quantity } from '../../lib/utils/units';

type Measured = 'force' | 'moment' | 'displacement' | 'rotation';
const MEASURED: readonly Measured[] = ['force', 'moment', 'displacement', 'rotation'];
const KN_PER: Record<UnitPreset, number> = { SI: 1, SImm: 1, MKS: 9.80665, Imperial: 4.4482216152605 };
const KNM_PER: Record<UnitPreset, number> = { SI: 1, SImm: 1, MKS: 9.80665, Imperial: 4.4482216152605 * 0.3048 };
const M_PER: Record<UnitPreset, number> = { SI: 0.001, SImm: 0.001, MKS: 0.01, Imperial: 0.0254 };
const PER = (q: Measured, us: UnitPreset) => (q === 'force' ? KN_PER[us] : q === 'moment' ? KNM_PER[us] : q === 'displacement' ? M_PER[us] : 0.001);
const SYSTEMS = Object.keys(KN_PER) as UnitPreset[];

let seed = 1;
const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const value = (top: number) => (next() < 0.06 ? 0 : (next() < 0.5 ? -1 : 1) * top * 10 ** (-6 * next()));

const ROWS = 40;
type Cell = readonly [Measured, number];
type Table = 'displacements' | 'reactions' | 'forces';
let cells: Record<Table, Cell[]>;

const ids = Array.from({ length: ROWS }, (_, i) => i + 1);
const force = () => value(5000), moment = () => value(9000), move = () => value(0.4), turn = () => value(0.05);

function solved(space: boolean) {
  const mode = space ? '3d' : '2d';
  uiStore.analysisMode = mode;
  cells = { displacements: [], reactions: [], forces: [] };
  const put = (table: Table, q: Measured, v: number, shown = v) => { cells[table].push([q, shown]); return v; };
  if (space) {
    resultsStore.setResults3D({
      displacements: ids.map((nodeId) => ({ nodeId, ...Object.fromEntries((['ux', 'uy', 'uz'] as const).map((k) => [k, put('displacements', 'displacement', move())])), ...Object.fromEntries((['rx', 'ry', 'rz'] as const).map((k) => [k, put('displacements', 'rotation', turn())])) })),
      reactions: ids.map((nodeId) => ({ nodeId, ...Object.fromEntries((['fx', 'fy', 'fz'] as const).map((k) => [k, put('reactions', 'force', force())])), ...Object.fromEntries((['mx', 'my', 'mz'] as const).map((k) => [k, put('reactions', 'moment', moment())])) })),
      elementForces: ids.map((elementId) => ({ elementId,
        ...Object.fromEntries(['nStart', 'nEnd', 'vyStart', 'vyEnd', 'vzStart', 'vzEnd'].map((k) => [k, put('forces', 'force', force())])),
        ...Object.fromEntries(['mxStart', 'mxEnd', 'myStart', 'myEnd', 'mzStart', 'mzEnd'].map((k) => { const v = moment(); return [k, put('forces', 'moment', v, -v)]; })) })),
    } as never);
    return;
  }
  resultsStore.setResults({
    displacements: ids.map((nodeId) => ({ nodeId, ux: put('displacements', 'displacement', move()), uz: put('displacements', 'displacement', move()), ry: put('displacements', 'rotation', turn()) })),
    reactions: ids.map((nodeId) => ({ nodeId, rx: put('reactions', 'force', force()), rz: put('reactions', 'force', force()), my: ((v) => put('reactions', 'moment', v, -v))(moment()) })),
    elementForces: ids.map((elementId) => ({ elementId,
      ...Object.fromEntries(['nStart', 'nEnd', 'vStart', 'vEnd'].map((k) => [k, put('forces', 'force', force())])),
      ...Object.fromEntries(['mStart', 'mEnd'].map((k) => { const v = moment(); return [k, put('forces', 'moment', v, -v)]; })) })),
  } as never);
}

const numbers = (html: string) => [...html.matchAll(/<td class="num[^"]*">([^<]*)<\/td>/g)].map((m) => m[1]!);
function shown(table: Table): string[] {
  resultsTableView.tab = table;
  return numbers(render(ResultsTable).body);
}
const TABLES: readonly Table[] = ['displacements', 'reactions', 'forces'];
const all = () => TABLES.map(shown);
const choose = (d: Partial<Record<Quantity, number>>) => { for (const q of MEASURED) projectSetup.setDecimals(q, d[q] ?? null); };
const decimalsOf = (text: string) => text.split('.')[1]?.length ?? 0;

function expectRounded(text: string, exact: number, decimals: number) {
  expect(text).toMatch(decimals ? new RegExp(`^-?\\d+\\.\\d{${decimals}}$`) : /^-?\d+$/);
  expect(Math.abs(Number(text) - exact), `${text} for ${exact}`).toBeLessThanOrEqual(0.5 * 10 ** -decimals + Math.abs(exact) * 1e-12);
  if (Number(text) === 0) expect(text).not.toContain('-');
}

beforeEach(() => { seed = 20270101; modelStore.clear(); resultsStore.clear(); resultsStore.clear3D(); projectSetup.startNew(); uiStore.unitSystem = 'SI'; choose({}); });
afterEach(() => { resultsStore.clear(); resultsStore.clear3D(); modelStore.clear(); uiStore.clearSelection(); uiStore.analysisMode = '2d'; uiStore.unitSystem = 'SI'; choose({}); resultsTableView.tab = 'displacements'; });

describe.each([['2D', false], ['3D', true]] as const)('the %s results table', (_, space) => {
  it.each(SYSTEMS)('in %s, every figure is the solver\'s own, rounded to the decimals chosen for its quantity', (us) => {
    solved(space);
    uiStore.unitSystem = us;
    for (let d = 0; d <= MAX_DECIMALS; d++) {
      const chosen = { force: d, moment: MAX_DECIMALS - d, displacement: (d + 3) % (MAX_DECIMALS + 1), rotation: (d + 5) % (MAX_DECIMALS + 1) };
      choose(chosen);
      for (const table of TABLES) {
        const texts = shown(table);
        expect(texts.length).toBe(cells[table].length);
        expect(texts.length).toBeGreaterThan(0);
        texts.forEach((text, i) => { const [q, v] = cells[table][i]!; expectRounded(text, v / PER(q, us), chosen[q]); });
      }
    }
  });

  it.each(SYSTEMS)('in %s, without a choice it reads as it always did', (us) => {
    solved(space);
    uiStore.unitSystem = us;
    for (const table of TABLES) {
      const fixed = space && table === 'forces' ? 2 : 4;
      shown(table).forEach((text, i) => { const [q, v] = cells[table][i]!; expect(decimalsOf(text)).toBe(fixed); expect(Math.abs(Number(text) - v / PER(q, us))).toBeLessThanOrEqual(0.5 * 10 ** -fixed * (1 + 1e-6)); });
    }
  });

  it('a choice moves the columns of its own quantity and no other', () => {
    solved(space);
    const before = all();
    for (const q of MEASURED) {
      choose({ [q]: 1 });
      all().forEach((texts, k) => texts.forEach((text, i) => {
        if (cells[TABLES[k]!][i]![0] === q) expect(decimalsOf(text)).toBe(1);
        else expect(text).toBe(before[k]![i]);
      }));
    }
    choose({});
    expect(all()).toEqual(before);
  });

  it('only how the results read changes: the results and their export keep every digit', () => {
    solved(space);
    const results = () => JSON.stringify(space ? resultsStore.results3D : resultsStore.results);
    const file = () => exportResultsCSV().split('\n').filter((line) => line && !line.startsWith('#')).join('\n');
    const kept = [results(), file()];
    choose({ force: 0, moment: 0, displacement: 0, rotation: 0 });
    all();
    expect([results(), file()]).toEqual(kept);
  });
});

it('a displacement asked for in metres takes its decimals in metres', () => {
  solved(true);
  uiStore.unitSystem = 'MKS';
  projectSetup.setUnit('displacement', 'm');
  choose({ displacement: 5 });
  const texts = shown('displacements');
  cells.displacements.forEach(([q, v], i) => { if (q === 'displacement') expectRounded(texts[i]!, v, 5); });
});

it('another project on screen reads with its own decimals', () => {
  solved(false);
  choose({ moment: 1 });
  const first = projectSetup.capture();
  projectSetup.startNew();
  expect(new Set(shown('forces').map(decimalsOf))).toEqual(new Set([4]));
  projectSetup.adopt(first);
  expect(new Set(shown('forces').map(decimalsOf))).toEqual(new Set([1, 4]));
});

describe('the results of slabs in PRO', () => {
  const plain = (v: number) => `auto ${v}`;

  it.each(SYSTEMS)('in %s, a stress, a moment and a shear per metre take the decimals of the stress, the moment and the force', (us) => {
    uiStore.unitSystem = us;
    const QUANTITY = { stress: 'stress', moment: 'moment', shear: 'force' } as const;
    for (const q of ['stress', 'moment', 'shear'] as const) for (let d = 0; d <= MAX_DECIMALS; d++) {
      for (const other of Object.values(QUANTITY)) projectSetup.setDecimals(other, other === QUANTITY[q] ? d : null);
      for (let k = 0; k < 50; k++) {
        const v = value(20000);
        expectRounded(fmtShell(v, q, plain), toShell(v, q), d);
        for (const rest of (['stress', 'moment', 'shear'] as const).filter((x) => x !== q)) expect(fmtShell(v, rest, plain)).toBe(plain(toShell(v, rest)));
      }
    }
    for (const other of Object.values(QUANTITY)) projectSetup.setDecimals(other, null);
  });

  it('the table of faces and shears follows them, and reads as before without a choice', () => {
    uiStore.analysisMode = 'pro';
    const n = [[0, 0], [2, 0], [2, 2], [0, 2]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
    const elementId = modelStore.addQuad(n as never, 1, 0.2);
    resultsStore.setResults3D({ displacements: [], reactions: [], elementForces: [], quadStresses: [{ elementId, sigmaXx: 1000, sigmaYy: 0, tauXy: 0, mx: 0, my: 0, mxy: 0, vonMises: 1000, qx: 7.654321, qy: -0.00123 }] } as never);
    const figures = () => [...render(ProShellFacesTable).body.matchAll(/<td[^>]*>(-?[\d.]+(?:e[+-]\d+)?)<\/td>/g)].map((m) => m[1]!).slice(-6);
    const before = ['1000.00', '1000.00', '1000.00', '1000.00', '7.65', '-1.230e-3'];
    expect(figures()).toEqual(before);
    projectSetup.setDecimals('stress', 1); projectSetup.setDecimals('force', 4);
    expect(figures()).toEqual(['1000.0', '1000.0', '1000.0', '1000.0', '7.6543', '-0.0012']);
    projectSetup.setDecimals('stress', null); projectSetup.setDecimals('force', null);
    expect(figures()).toEqual(before);
  });

  it.each([['SI', 'kN·m/m', 1], ['SImm', 'kN·m/m', 1], ['MKS', 'tf·m/m', 9.80665], ['Imperial', 'kip·ft/ft', 4.4482216152605]] as const)('in %s, the moments of the selected slab take the decimals of the moment, in %s', (us, unit, per) => {
    uiStore.analysisMode = 'pro';
    const outline = [[0, 0], [2, 0], [2, 2], [0, 2]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
    const made = createPlate({ outline, materialId: 1, thickness: 0.2 });
    if (!('id' in made)) throw Error(made.problem);
    applyPlateMeshes([planPlateMesh(made.id)!]);
    expect(modelStore.quads.size).toBeGreaterThan(0);
    resultsStore.setResults3D({ displacements: [], reactions: [], elementForces: [], quadStresses: [...modelStore.quads.keys()].map((elementId) => ({ elementId, sigmaXx: 0, sigmaYy: 0, tauXy: 0, mx: 23.456789, my: 23.456789, mxy: 0, vonMises: 0 })) } as never);
    uiStore.selectPlates([made.id]);
    uiStore.unitSystem = us;
    const row = () => { const m = /data-testid="plate-result-muu"[\s\S]*?<span[^>]*>([^<]*)<\/span>[\s\S]*?<td class="num[^"]*">([^<]*)</.exec(render(PlateResults).body)!; return [m[1], m[2]]; };
    const exact = 23.456789 / per, before = row();
    expect(before).toEqual([unit, exact.toFixed(2)]);
    projectSetup.setDecimals('force', 0);
    expect(row()).toEqual(before);
    projectSetup.setDecimals('moment', 5);
    expect(row()[0]).toBe(unit);
    expectRounded(row()[1]!, exact, 5);
  });
});

describe('the reading beside the decimals in the project\'s units', () => {
  const reads = (kind: 'displacement' | 'rotation' | 'moment') => [.../data-testid="pu-read-[^>]*>([\s\S]*?)<\/td>/.exec(render(UnitRow, { props: { kind } }).body)![1]!.replace(/<!--[\s\S]*?-->/g, '').matchAll(/[^<>]+(?=<|$)/g)].map((m) => m[0].trim()).filter((x) => x && !/^\/?span/.test(x));

  it('shows a displacement and a rotation also in the unit of the results tables, once their decimals are chosen', () => {
    expect([reads('displacement'), reads('rotation')].map((r) => r.length)).toEqual([1, 1]);
    choose({ displacement: 1, rotation: 2 });
    expect(reads('displacement')).toEqual(['0 m', '12.3 mm']);
    expect(reads('rotation')).toEqual(['0 rad', '2.10 mrad']);
  });

  it('shows one reading where the tables use the same unit, and for any other quantity', () => {
    choose({ displacement: 1, moment: 1 });
    expect(reads('moment')).toEqual(['57.4 kN·m']);
    for (const [us, text] of [['MKS', '1.2 cm'], ['Imperial', '0.5 in'], ['SImm', '12.3 mm']] as const) { uiStore.unitSystem = us; expect(reads('displacement')).toEqual([text]); }
  });
});
