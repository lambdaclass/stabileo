import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import '../../store/index';
import { parseBuildingSpec } from '../../pro/ai-building/spec';
import { draftBuilding } from '../../pro/ai-building/draft';
import { buildingAssumptions, lengthsIn, loadMentioned, mentioned, snapshotAssumptions, withEdits } from '../assumptions';
import { draftFindings, noteRefused } from '../draft-check';
import { parsePlanBuildingSpec } from '../../pro/ai-building/plan-spec';
import { aiProvenance } from '../ai-provenance';
import { assistantBrief } from '../handoff';
import { isUnreviewedAiDraft, provenanceDay } from '../../model/provenance';
import { codeToModel } from '../../model/code/format';
import type { ModelSnapshot } from '../../store/history.svelte';
import { loadFromShareLink } from '../../utils/url-sharing';
import { codeShareUrl, plainCodeFragment } from '../../model/code/share';
import { modelToCode } from '../../model/code/format';

const spec = () => parseBuildingSpec({
  axes_x: [0, 5, 10], axes_y: [0, 6],
  levels: [
    { name: 'PB', elevation: 0 },
    { name: 'P1', elevation: 3.2, columns: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]], beams: [{ from: [0, 0], to: [2, 0] }, { from: [0, 1], to: [2, 1] }, { from: [0, 0], to: [0, 1] }, { from: [1, 0], to: [1, 1] }, { from: [2, 0], to: [2, 1] }], slabs: [[0, 0], [1, 0]] },
  ],
  column_section: { b: 0.3, h: 0.3 }, beam_section: { b: 0.2, h: 0.5 }, slab_thickness: 0.12,
  dead_load: 2, live_load: 3,
});

describe('where a drafted value came from', () => {
  it('finds a size in metres, centimetres or millimetres', () => {
    expect(mentioned('columns 30x30 cm', 0.3, 0.3)).toBe(true);
    expect(mentioned('columns 300 mm', 0.3)).toBe(true);
    expect(mentioned('beams 20x45', 0.2, 0.5)).toBe(false);
  });

  it('reads lengths only where they are written with their unit', () => {
    expect(lengthsIn('2 bays of 5 m by 1 of 6 m, 3,20 m storey')).toEqual([5, 6, 3.2]);
    expect(lengthsIn('vanos de 5 y 6 metros, columnas 30x50 cm, 120 mm')).toEqual([5, 6, 0.3, 0.5, 0.12]);
    expect(lengthsIn('3 pisos de oficinas, 100 m² por planta, 3 kN/m2')).toEqual([]);
  });

  it('does not take "3 storeys" for a 3 m storey', () => {
    const s = parseBuildingSpec({ axes_x: [0, 5], axes_y: [0, 5], levels: [{ name: 'PB', elevation: 0 }, ...[1, 2, 3].map((k) => ({ name: `P${k}`, elevation: 3 * k, columns: [[0, 0], [1, 0], [0, 1], [1, 1]] }))], column_section: { b: 0.3, h: 0.3 }, dead_load: 2, live_load: 3 });
    const source = (text: string) => buildingAssumptions(s, text, 'H-25').find((a) => a.key === 'storeys')!.source;
    expect(source('un edificio de 3 pisos sobre una grilla de 5 m')).toBe('assistant');
    expect(source('3 pisos de 3 m sobre una grilla de 5 m')).toBe('message');
  });

  it('counts a load only when it is written with its unit', () => {
    expect(loadMentioned('2 bays, live load 3 kN/m2', 2)).toBe(false);
    expect(loadMentioned('2 bays, live load 3 kN/m²', 3)).toBe(true);
    expect(loadMentioned('dead 2,5 kPa', 2.5)).toBe(true);
  });

  it('marks each assumption of a building as the person\'s, the AI\'s or the app\'s rule', () => {
    const list = buildingAssumptions(spec(), 'Office: 2 bays of 5 m by 1 of 6 m, 3.2 m storey, 30x30 cm columns, live load 3 kN/m2', 'H-25');
    const by = Object.fromEntries(list.map((a) => [a.key, a.source]));
    expect(by).toMatchObject({ grid: 'message', storeys: 'message', column: 'message', beam: 'assistant', slab: 'assistant', dead: 'assistant', live: 'message', concrete: 'app', base: 'app', selfWeight: 'app' });
    expect(list.find((a) => a.key === 'column')!.edit!.map((e) => [e.field, e.value, e.unit])).toEqual([['column.b', 30, 'cm'], ['column.h', 30, 'cm']]);
  });

  it('lists the materials, sections, supports and loads of a model written member by member', () => {
    const snap = {
      materials: [[1, { name: 'Steel S275', e: 210000 }]],
      sections: [[1, { name: 'IPE 300' }]],
      supports: [[1, { type: 'fixed' }], [2, { type: 'pinned' }]],
      loads: [{ type: 'distributed', data: { id: 1, caseId: 1 } }, { type: 'nodal', data: { id: 2, caseId: 2 } }],
    };
    const list = snapshotAssumptions(snap, 'a 6 m IPE 300 beam');
    expect(list.map((a) => [a.key, a.source])).toEqual([['material-Steel S275', 'assistant'], ['sections', 'message'], ['supports', 'assistant'], ['loads', 'assistant']]);
  });
});

describe('a draft redrawn with the person\'s values', () => {
  it('takes sizes in centimetres and keeps them inside the accepted ranges', () => {
    const s = withEdits(spec(), { 'column.b': 40, 'column.h': 400, slabThickness: 15, deadLoad: 1.5 });
    expect(s.column).toEqual({ b: 0.4, h: 2 });
    expect(s.slabThickness).toBeCloseTo(0.15, 12);
    expect(s.deadLoad).toBe(1.5);
    expect(s.liveLoad).toBe(3);
    expect(s.beam).toEqual({ b: 0.2, h: 0.5 });
  });
});

describe('the checks on a draft before it is applied', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('say what to look at, errors first', () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
    modelStore.addElement(a, b);
    const found = draftFindings();
    expect(found.length).toBeGreaterThan(0);
    expect(found[0]!.severity).toBe('error');
    expect(found.every((f) => f.text.length > 0 && f.count >= 1)).toBe(true);
  });

  it('find nothing to fix on a drafted building', () => {
    draftBuilding(spec());
    expect(draftFindings().filter((f) => f.severity === 'error')).toEqual([]);
  });

  it('say what placing a building left out, on that building\'s draft only', () => {
    const placed = draftBuilding(parsePlanBuildingSpec({
      levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }],
      columns: [[0, 0], [5, 0], [5, 5], [0, 5]].map((at) => ({ at, b: 0.3, h: 0.3, from: 'PB', to: 'P1' })),
      slabs: [{ level: 'P1', at: [20, 20], thickness: 0.15 }],
    }));
    const refused = (placed as { refused?: string[] }).refused ?? [];
    expect(refused).toHaveLength(1);
    noteRefused(refused);
    try {
      const left = draftFindings(true).find((f) => f.text.includes(refused[0]!));
      expect(left).toMatchObject({ severity: 'warning', count: 1 });
      expect(draftFindings(false).some((f) => f.text.includes(refused[0]!)), 'not on a draft that is no building').toBe(false);
    } finally {
      noteRefused([]);
    }
  });
});

describe('an applied AI draft', () => {
  it('stays unreviewed with its request and assumptions until someone marks it reviewed', () => {
    const p = aiProvenance({ assistant: 'Stabileo AI · Claude Opus 5.5', request: 'a 6 m beam', assumptions: buildingAssumptions(spec(), '', 'H-25'), params: { kind: 'grid' }, atIso: '2026-12-07T12:00:00Z' });
    expect(p).toMatchObject({ source: 'ai-assistant', fileName: 'Stabileo AI · Claude Opus 5.5', status: 'generated-unreviewed', generatorParams: { request: 'a 6 m beam', answer: { kind: 'grid' } } });
    expect(p.assumptions.length).toBeGreaterThan(5);
    expect(isUnreviewedAiDraft(p)).toBe(true);
    expect(isUnreviewedAiDraft({ ...p, status: 'reviewed' })).toBe(false);
  });
});

describe('the day a draft was made', () => {
  it('is the reader\'s day, not the UTC one', () => {
    expect(provenanceDay(new Date(2026, 11, 7, 23, 30).toISOString())).toBe('2026-12-07');
    expect(provenanceDay(new Date(2026, 11, 7, 0, 30).toISOString())).toBe('2026-12-07');
    expect(provenanceDay('not a date')).toBe('not a date');
  });
});

describe('the brief for another assistant', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('carries the model as code Stabileo reads back, the request and how to return a link', () => {
    draftBuilding(spec());
    const brief = assistantBrief(modelStore.snapshot() as ModelSnapshot, 'add a storey');
    expect(brief).toContain('https://stabileo.com/ai/model-code.md');
    expect(brief).toContain('#code=t.');
    expect(brief).toContain('What the engineer wants: add a storey');
    const code = /```stabileo-model\n([\s\S]*?)```/.exec(brief)![1]!;
    const back = codeToModel(code);
    expect(back.errors).toEqual([]);
    expect(back.snapshot!.elements).toHaveLength(modelStore.elements.size);
    expect(back.snapshot!.loads!.some((l) => (l.data as { fromDef?: number }).fromDef !== undefined)).toBe(false);
    expect(back.snapshot!.groups!.some(([, g]) => g.kind === 'floorLoad')).toBe(true);
  });
});

describe('a model an assistant sends back as a link', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); vi.stubGlobal('window', { dispatchEvent: vi.fn() }); });
  afterEach(() => vi.unstubAllGlobals());

  it('opens as an unreviewed AI draft, and a link the app made does not', async () => {
    draftBuilding(spec());
    const snap = modelStore.snapshot() as ModelSnapshot;
    const code = modelToCode(snap);
    const appLink = codeShareUrl(snap, 'https://stabileo.com/app/pro').url;

    expect(loadFromShareLink(`https://stabileo.com/app/pro${plainCodeFragment(code)}`)).toBe(true);
    await vi.waitFor(() => expect(isUnreviewedAiDraft(modelStore.model.provenance)).toBe(true));
    expect(modelStore.model.provenance!.assumptions.length).toBeGreaterThan(0);
    expect(modelStore.elements.size).toBe(snap.elements.length);

    expect(loadFromShareLink(appLink)).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(modelStore.model.provenance).toBeUndefined();
  });
});
