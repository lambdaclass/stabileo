import { beforeEach, describe, expect, it } from 'vitest';
import { applyWorkbook } from '../apply';
import { parseWorkbook } from '../parse';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { currentWorkbookSheets } from '../../store/project-workbook';

beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); });

function frame() {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3), c = modelStore.addNode(4, 0, 3), d = modelStore.addNode(4, 0, 0);
  modelStore.addElement(a, b); modelStore.addElement(b, c); modelStore.addElement(c, d);
  modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(d, 'fixed3d');
}
const book = () => Object.fromEntries(currentWorkbookSheets(5, { results: false }).map((s) => [s.name, s.rows]));

describe('a load case\'s alternatives in the workbook', () => {
  it('are written beside its type, empty for a case that always adds', () => {
    frame();
    modelStore.addLoadCase('Snow balanced', 'S', { alternatives: 'snow:roof' });
    modelStore.addLoadCase('Snow unbalanced', 'S', { alternatives: 'snow:roof' });
    modelStore.addLoadCase('Crane at frame 1', 'L', { alternatives: 'crane' });
    const rows = book().LoadCases as unknown[][];
    expect(rows[0]).toEqual(['id', 'name', 'type', 'alternatives']);
    const byName = new Map(rows.slice(1).map((r) => [r[1], r[3]]));
    expect(byName.get('Snow balanced')).toBe('snow:roof');
    expect(byName.get('Crane at frame 1')).toBe('crane');
    expect([...byName.values()].filter((v) => v === '').length).toBe(rows.length - 1 - 3);
  });

  it('come back as they went: snow patterns and crane positions stay one-at-a-time variants', () => {
    frame();
    modelStore.addLoadCase('Snow balanced', 'S', { alternatives: 'snow:roof' });
    modelStore.addLoadCase('Crane at frame 1', 'L', { alternatives: 'crane' });
    // The load sheets import only where global axes are on (not in production): the cases' sheet is read either way.
    const { LoadData: _l, SelfWeight: _s, ...cases0 } = book();
    const cases = parseWorkbook(cases0).model.loadCases as Array<{ name: string; alternatives?: string }>;
    expect(cases.find((c) => c.name === 'Snow balanced')?.alternatives).toBe('snow:roof');
    expect(cases.find((c) => c.name === 'Crane at frame 1')?.alternatives).toBe('crane');
    expect(cases.filter((c) => c.alternatives === undefined).length).toBe(cases.length - 2);
  });

  it('reach the model when the workbook is opened, a key with a leading hyphen included', () => {
    frame();
    modelStore.addLoadCase('Snow balanced', 'S', { alternatives: 'snow:roof' });
    modelStore.addLoadCase('Crane at frame 1', 'L', { alternatives: '-crane' });
    const before = modelStore.loadCases.map((c) => [c.name, c.type, c.alternatives]);
    const { LoadData: _l, SelfWeight: _s, ...sheets } = book();
    modelStore.clear();
    expect(applyWorkbook(sheets).loaded.nodes).toBe(4);
    expect(modelStore.loadCases.map((c) => [c.name, c.type, c.alternatives])).toEqual(before);
  });

  it('a workbook made before the column existed still imports, its cases adding as they always did', () => {
    const old = { LoadCases: [['id', 'name', 'type'], [1, 'Dead', 'D'], [2, 'Live', 'L']] };
    const r = parseWorkbook(old);
    expect(r.problems.filter((p) => p.sheet === 'LoadCases')).toEqual([]);
    expect(r.model.loadCases).toEqual([{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }]);
  });
});
