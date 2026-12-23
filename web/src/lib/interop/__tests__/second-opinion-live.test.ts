import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readSnapshot } from '../connect/flows';
import { installLinked } from '../update';
import { modelStore, resultsStore } from '../../store';
import { tablesFromSnapshot } from '../second-opinion/tables';
import { resultsFromSnapshot } from '../second-opinion/state.svelte';
import { runSecondOpinion } from '../second-opinion/run';

const fixture = (name: string) => JSON.parse(readFileSync(join(import.meta.dirname, '../../../../../connect/fixtures', name), 'utf8'));
const model = fixture('csi-etabs.json');
const results = fixture('csi-results-etabs.json');

describe('a running ETABS: its model and its results through Stabileo Connect', () => {
  it('brings the stories, the rigid floor, the mass source and the shear areas with the model', async () => {
    const { model: x } = await readSnapshot({ format: 'csi', data: structuredClone(model) }, 'etabs', 'C:\\models\\tower.EDB');
    expect(x.levels).toEqual([{ name: 'Base', z: 0 }, { name: 'Story1', z: 3 }]);
    expect(x.diaphragms).toEqual([{ id: 'D1@Story1', nodes: ['1@Story1', '2@Story1', '4@Story1', '3@Story1'] }]);
    expect(x.mass).toEqual({ elements: true, cases: [{ case: 'Live', factor: 0.25 }] });
    expect(x.sections.find((s) => s.id === 'W1')!.asy).toBeCloseTo(0.005, 12);
  });

  it('reads the results as the tables of an export, in kN and m, objects named as in the model', () => {
    const t = tablesFromSnapshot(results)!;
    expect(t.units?.label).toBe('KN, m, C');
    const r = resultsFromSnapshot(results, 'etabs')!;
    expect([...r.cases.keys()].sort()).toEqual(['Dead', 'ULS', 'Wind']);
    expect(r.cases.get('Wind')!.displacements.get('2@Story1')).toEqual([0.012, 0, -0.001, 0, 0.002, 0]);
    expect(r.cases.get('Dead')!.stations.map((s) => [s.member, s.x])).toEqual([['B1@Story1', 0], ['B1@Story1', 3]]);
    expect(r.modes.map((m) => m.period)).toEqual([0.42, 0.31]);
    expect(r.drifts).toEqual([{ story: 'Story1', case: 'Wind', dir: 'X', drift: 0.004, label: '2' }]);
    expect(tablesFromSnapshot({ schema: 'stabileo.csi', tables: {} })).toBeNull();
    expect(resultsFromSnapshot('nonsense', 'etabs')).toBeNull();
  });

  it('pairs every result with the model the same session sent, a meshed beam through its pieces', async () => {
    const { model: x } = await readSnapshot({ format: 'csi', data: structuredClone(model) }, 'etabs', 'C:\\models\\tower.EDB');
    modelStore.clear(); resultsStore.clear();
    installLinked(x, { program: 'etabs', document: 'C:\\models\\tower.EDB' });
    const out = runSecondOpinion(resultsFromSnapshot(results, 'etabs')!, 'etabs');
    if (!out.ok) throw new Error(`${out.reason} ${out.detail ?? ''}`);
    expect(out.opinion.unmatched).toEqual({ cases: [], nodes: 0, members: 0 });
    expect(out.opinion.families.find((f) => f.family === 'forces')!.compared).toBeGreaterThan(0);
    expect(out.opinion.drifts[0]!.ours).not.toBeNull();
    expect(out.opinion.modes.every((m) => m.ours !== null)).toBe(true);
  });
});
