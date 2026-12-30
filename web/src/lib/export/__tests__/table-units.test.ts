import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../store';
import { projectSetup } from '../../store/project-setup.svelte';
import { currentWorkbookSheets } from '../../store/project-workbook';
import { initSolver } from '../../engine/wasm-solver';
import { parseWorkbook } from '../../excel-import/parse';
import { materialize, type WorkbookPart, type WorkbookSheet } from '../workbook-cells';
import { partInUnits, rowsInUnits } from '../table-units';
import { systemOf } from '../../utils/unit-choice';
import { EVERY_PAIR, OTHER_CHOICES, worth } from '../../utils/__tests__/reference-units';

const CHOICES = OTHER_CHOICES;
const NOT_A_UNIT = new Set(['rad', 'deg', '°', '%', 'Hz', 's', 'kg', 't', 'g', '-', '°C', '°F', 'm/s²']);
const unitIn = (h: unknown) => /[[(]([^()[\]]+)[\])]$/.exec(String(h))?.[1];

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); resultsStore.clear(); });
afterEach(() => { projectSetup.setUnits({ system: 'SI' }); modelStore.clear(); resultsStore.clear(); });

/** A portal with one of each thing a workbook states: a spring, a taper-free section, a temperature, a prestress, partial and global loads. */
function portal(solve = false): void {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3.2), c = modelStore.addNode(6.096, 1.5, 3.2), d = modelStore.addNode(6.096, 1.5, 0);
  const col = modelStore.addElement(a, b), beam = modelStore.addElement(b, c); modelStore.addElement(c, d);
  modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(d, 'spring3d', { kx: 12000, ky: 9000, kz: 45000, krx: 700, kry: 800, krz: 900 } as never);
  modelStore.addNodalLoad3D(b, 4, 1.25, -20, 0.5, 0, 2, 1);
  modelStore.addDistributedLoad3D(beam, 0, 0, -2.4516625, -7.5);
  modelStore.addPointLoadOnElement3D(beam, 1.1, 0, -3.3);
  modelStore.addThermalLoad(col, 15, 4);
  if (!solve) return;
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
}

/** Every number of a sheet, in kN and metres by what its own heading or its row's unit says. */
function base(s: WorkbookSheet): Array<Array<unknown>> {
  const [header, ...rows] = s.rows, unitAt = header!.indexOf('unit');
  const one = (u: string | undefined) => (!u || NOT_A_UNIT.has(u) ? 1 : worth(u));
  return rows.map((r) => r.map((v, i) => {
    if (typeof v !== 'number') return i === unitAt ? '' : v;
    const own = unitIn(header![i]);
    return v * one(own) * (unitAt >= 0 && !own && /^(value|max|min|applied|reactions|residual)$/.test(String(header![i])) ? one(String(r[unitAt] || '')) : 1);
  }));
}

describe('the project workbook in the project\'s units', () => {
  it('says the same quantities in any units, cell by cell, each by the unit its own heading states', () => {
    portal(true);
    const si = currentWorkbookSheets(5, { design: false }).filter((s) => s.name !== 'Cover' && s.name !== 'Conventions');
    const degrees = (s: WorkbookSheet, i: number) => ['°C', '°F'].includes(unitIn(s.rows[0]![i]) ?? '') || /temp/i.test(String(s.rows[0]![i]));
    let compared = 0, headed = 0;
    for (const c of CHOICES) {
      projectSetup.setUnits(c);
      const own = new Map(currentWorkbookSheets(5, { design: false }).map((s) => [s.name, s]));
      for (const s of si) {
        const mine = own.get(s.name)!, want = base(s), got = base(mine);
        expect(got.length, s.name).toBe(want.length);
        headed += mine.rows[0]!.filter((h, i) => h !== s.rows[0]![i]).length;
        want.forEach((r, k) => r.forEach((v, i) => {
          if (degrees(s, i) || String(s.rows[k + 1]![s.rows[0]!.indexOf('unit')]) === '°C') return;
          const at = `${s.name} row ${k + 2} «${mine.rows[0]![i]}» in ${uiStore.unitSystem}`;
          if (typeof v !== 'number') { if (s.rows[0]![i] !== 'unit') expect(got[k]![i], at).toEqual(v); return; }
          compared++;
          expect(Math.abs((got[k]![i] as number) - v), `${at}: ${got[k]![i]} for ${v}`).toBeLessThanOrEqual(1e-9 * Math.abs(v) + 1e-15);
        }));
      }
    }
    expect(compared).toBeGreaterThan(5000);
    expect(headed).toBeGreaterThan(50);
  });

  it('is imported back as the same model from any units', () => {
    portal();
    const book = () => { const { LoadData: _l, SelfWeight: _s, ...rest } = Object.fromEntries(currentWorkbookSheets(5, { results: false, design: false }).map((s) => [s.name, s.rows])); return parseWorkbook(rest); };
    const si = book();
    expect(si.problems).toEqual([]);
    expect(si.model.nodes).toHaveLength(4);
    const close = (got: unknown, want: unknown, at: string): void => {
      if (typeof want === 'number' && typeof got === 'number') { expect(Math.abs(got - want), `${at}: ${got} for ${want}`).toBeLessThanOrEqual(1e-12 * Math.max(1e-9, Math.abs(want))); return; }
      if (want && typeof want === 'object') { expect(Object.keys(got as object), at).toEqual(Object.keys(want)); for (const k of Object.keys(want)) close((got as never)[k], (want as never)[k], `${at}.${k}`); return; }
      expect(got, at).toEqual(want);
    };
    for (const c of CHOICES) {
      projectSetup.setUnits(c);
      const back = book();
      expect(back.problems, uiStore.unitSystem).toEqual([]);
      close(back.model, si.model, uiStore.unitSystem);
    }
  });

  it('a name that ends in a unit is a name: the figures of its row and of those below still change', () => {
    const rows = [['name', 'E (MPa)'], ['H-30 (MPa)', 25000], ['Wind (kN)', 200000]];
    expect(rowsInUnits(rows, 'MKS')).toEqual([['name', 'E (kgf/cm²)'], ['H-30 (MPa)', expect.closeTo(254929.05, 1)], ['Wind (kN)', expect.closeTo(2039432.4, 0)]]);
    expect(rowsInUnits([...rows, ['name', 'N (kN)'], ['Wind (kN)', 9.80665]], 'MKS').slice(-2)).toEqual([['name', 'N (tf)'], ['Wind (kN)', 1]]);
  });

  it('is written in SI exactly as it always was, the very same sheets', () => {
    const part: WorkbookPart = { name: 'Nodes', rows: [['id', 'x [m]'], [1, 0.1 + 0.2]] };
    expect(partInUnits(part, 'SI')).toBe(part);
    const rows = [['N (kN)'], [0.1 + 0.2]];
    expect(rowsInUnits(rows, 'SI')).toBe(rows);
  });

  it('streams what it writes whole', () => {
    const header = ['element', 'N [kN]', 'My [kN·m]', 'x [m]'], body = [[1, 10, -4, 0], [1, 12, 3, 2.5]];
    for (const us of EVERY_PAIR) {
      const whole = materialize(partInUnits({ name: 'Stations', rows: [header, ...body] }, us));
      const streamed = materialize(partInUnits({ name: 'Stations', header, columns: 4, count: () => 2, body: function* () { yield* body; } } as never, us));
      expect(streamed).toEqual(whole);
    }
  });

  it('reads a shell\'s stresses as stresses and a load of the same unit as a load', () => {
    const us = systemOf({ system: 'MKS' });
    const shell = materialize(partInUnits({ name: 'Shells', rows: [['id', 'sxx [kN/m²]', 'mx [kN·m/m]'], [1, 980.665, 9.80665]] }, us)).rows;
    expect(shell[0]).toEqual(['id', 'sxx [kgf/cm²]', 'mx [tf·m/m]']);
    expect(shell[1]![1]).toBeCloseTo(10, 12); expect(shell[1]![2]).toBeCloseTo(1, 12);
    const load = materialize(partInUnits({ name: 'Loads', rows: [['id', 'q [kN/m²]'], [1, 9.80665]] }, us)).rows;
    expect(load[0]).toEqual(['id', 'q [kgf/m²]']);
    expect(load[1]![1]).toBeCloseTo(1000, 9);
  });

  it('keeps a plate\'s aggregate size in mm, a rotation in rad and a count as it is', () => {
    const rows = materialize(partInUnits({ name: 'Materials', rows: [['id', 'aggregate [mm]', 'e [MPa]', 'rot [rad]', 'n'], [1, 20, 25000, 0.01, 7]] }, 'Imperial')).rows;
    expect(rows[0]).toEqual(['id', 'aggregate [mm]', 'e [ksi]', 'rot [rad]', 'n']);
    expect([rows[1]![1], rows[1]![3], rows[1]![4]]).toEqual([20, 0.01, 7]);
  });
});
