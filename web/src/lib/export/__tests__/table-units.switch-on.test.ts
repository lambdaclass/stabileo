/** The workbook with its loads and self-weight sheets, written in any units and any axes, is imported back as the same model. */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore, uiStore } from '../../store';
import { projectSetup } from '../../store/project-setup.svelte';
import { currentWorkbookSheets } from '../../store/project-workbook';
import { initSolver } from '../../engine/wasm-solver';
import { parseWorkbook } from '../../excel-import/parse';
import { allChoices, DEFAULT_AXES, type AxesChoice } from '../../axes/frame';
import { OTHER_CHOICES } from '../../utils/__tests__/reference-units';

const reset = () => { projectSetup.setUnits({ system: 'SI' }); projectSetup.setAxes(DEFAULT_AXES); modelStore.clear(); };
beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; reset(); });
afterEach(reset);

const AXES: AxesChoice[] = [DEFAULT_AXES, { up: '+Y', right: '+X', hand: 'right' }];

function loaded(): void {
  const n = [[0, 0, 0], [0, 0, 3.2], [6.096, 1.5, 3.2], [6.096, 1.5, 0]].map(([x, y, z]) => modelStore.addNode(x!, y!, z!));
  modelStore.addElement(n[0]!, n[1]!); modelStore.addElement(n[1]!, n[2]!); modelStore.addElement(n[2]!, n[3]!);
  modelStore.addSupport(n[0]!, 'fixed3d'); modelStore.addSupport(n[3]!, 'fixed3d');
  modelStore.addNodalLoad3D(n[1]!, 4, 1.25, -20, 0.5, 0, 2, 1);
  modelStore.addDistributedLoad3D(2, 0, 0, -2.4516625, -7.5, 0.5, 4, 1, { frame: 'global' });
  modelStore.addThermalLoad(1, 15, 4);
}

function close(got: unknown, want: unknown, at: string): void {
  if (typeof want === 'number' && typeof got === 'number') { expect(Math.abs(got - want), `${at}: ${got} for ${want}`).toBeLessThanOrEqual(1e-12 * Math.max(1e-3, Math.abs(want))); return; }
  if (want && typeof want === 'object') { expect(Object.keys(got as object).sort(), at).toEqual(Object.keys(want).sort()); for (const k of Object.keys(want)) close((got as never)[k], (want as never)[k], `${at}.${k}`); return; }
  expect(got, at).toEqual(want);
}

describe('the workbook with its loads', () => {
  it('comes back as the same loads from any units and axes', () => {
    loaded();
    const book = () => parseWorkbook(Object.fromEntries(currentWorkbookSheets(5, { results: false, design: false }).map((s) => [s.name, s.rows])));
    const si = book();
    expect(si.problems).toEqual([]);
    expect(si.model.loads.map((l) => l.type).sort()).toEqual(['distributed3d', 'nodal3d', 'thermal']);
    for (const axes of AXES) {
      projectSetup.setAxes(axes);
      for (const c of [{ system: 'SI' } as const, ...OTHER_CHOICES]) {
        projectSetup.setUnits(c);
        const back = book(), at = `${JSON.stringify(axes)} ${uiStore.unitSystem}`;
        expect(back.problems, at).toEqual([]);
        close(back.model.loads, si.model.loads, at);
        close(back.model.nodes, si.model.nodes, at);
      }
    }
  });

  it('comes back as the same loads from every one of the 48 axes, components that are zero included', () => {
    loaded();
    modelStore.addDistributedLoad3D(1, 0, 0, -3, -3, undefined, undefined, 1);
    modelStore.addNodalLoad3D(3, 0, 0, -9, 0, 0, 0, 1);
    const book = () => parseWorkbook(Object.fromEntries(currentWorkbookSheets(5, { results: false, design: false }).map((s) => [s.name, s.rows])));
    const stated = (m: ReturnType<typeof book>) => m.model.loads.map((l) => (l.type === 'distributed3d' ? { ...l, data: { qXI: 0, qXJ: 0, ...(l.data as object) } } : l)), si = book();
    for (const axes of allChoices()) {
      projectSetup.setAxes(axes);
      const back = book(), at = JSON.stringify(axes);
      expect(back.problems, at).toEqual([]);
      close(stated(back), stated(si), at);
      close(back.model.nodes, si.model.nodes, at);
    }
  });
});
