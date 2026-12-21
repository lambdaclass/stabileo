import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultGuideData, type ProjectGuideData } from '../types';
import { guideReportNotes, snapshotFromGuide, validateGuideData } from '../model';
import { analyzeProjectBrief, normalizeBriefAnalysis } from '../brief';

function valid(overrides: Partial<ProjectGuideData> = {}): ProjectGuideData {
  return { ...defaultGuideData(), location: 'Madrid, España', reviewed: true, ...overrides };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('project guide validation and model generation', () => {
  it('builds a real portal frame with separate dead and live cases', () => {
    const snapshot = snapshotFromGuide(valid());
    expect(snapshot.nodes).toHaveLength(4);
    expect(snapshot.elements).toHaveLength(3);
    expect(snapshot.loads.map(load => load.data.caseId)).toEqual([1, 2]);
    expect(snapshot.loadCases?.map(item => item.type)).toEqual(['D', 'L']);
    expect(snapshot.combinations).toHaveLength(2);
    expect(snapshot.projectInfo?.site).toBe('Madrid, España');
  });

  it('separates snow, wind and seismic actions and does not duplicate load IDs', () => {
    const snapshot = snapshotFromGuide(valid({ snowLoad: 1.5, windLoad: 12, seismicLoad: 8 }));
    expect(new Set(snapshot.loads.map(load => load.data.id)).size).toBe(snapshot.loads.length);
    expect(new Set(snapshot.loads.map(load => load.data.caseId))).toEqual(new Set([1, 2, 3, 4, 5]));
    expect(snapshot.loadCases?.map(item => item.type)).toEqual(['D', 'L', 'W', 'E', 'S']);
    expect(snapshot.combinations?.length).toBe(5);
  });

  it('duplicates nodal gravity loads for live and snow cases in a truss', () => {
    const snapshot = snapshotFromGuide(valid({ structureType: 'truss', snowLoad: 2 }));
    const live = snapshot.loads.filter(load => load.data.caseId === 2);
    const snow = snapshot.loads.filter(load => load.data.caseId === 5);
    expect(live.length).toBeGreaterThan(0);
    expect(snow.length).toBe(live.length);
    expect(snow.every(load => load.type === 'nodal')).toBe(true);
    expect(snow.every(load => Number(load.data.fz) < 0)).toBe(true);
  });

  it('rejects missing critical data and snow ratios without a dead load', () => {
    expect(validateGuideData(defaultGuideData())).toContain('location');
    expect(validateGuideData(valid({ reviewed: false }))).toContain('reviewed');
    expect(validateGuideData(valid({ deadLoad: 0, snowLoad: 1 }))).toContain('snowWithoutDeadLoad');
    expect(() => snapshotFromGuide(valid({ location: '' }))).toThrow('incompletos');
  });

  it('keeps the commission and the limitations in the report notes', () => {
    const notes = guideReportNotes(valid({ brief: 'Un pórtico de 12 m en Madrid', assumptions: ['Viento pendiente'], questions: ['Confirmar terreno'] }));
    expect(notes).toContain('Un pórtico de 12 m en Madrid');
    expect(notes).toContain('Viento pendiente');
    expect(notes).toContain('Confirmar terreno');
    expect(notes).toContain('no acredita por sí solo el cumplimiento normativo');
  });
});

describe('commission brief analysis', () => {
  it('normalizes supported values and keeps unanswered fields editable', () => {
    const data = normalizeBriefAnalysis({
      projectName: 'Nave logística', location: 'Valencia', code: 'eurocode', structureType: 'multiStory',
      span: 12, floors: 2, bays: 3, bayWidth: 6, floorHeight: 3.5,
      deadLoad: 5, liveLoad: 3, snowLoad: 0, windLoad: 20, seismicLoad: 0,
      assumptions: ['Se adopta IPE 300'], questions: ['Confirmar cimentación'],
    }, 'Encargo original');
    expect(data.projectName).toBe('Nave logística');
    expect(data.structureType).toBe('multiStory');
    expect(data.windLoad).toBe(20);
    expect(data.reviewed).toBe(false);
    expect(data.brief).toBe('Encargo original');
    expect(data.questions).toEqual(['Confirmar cimentación']);
  });

  it('routes the brief through the configured provider and parses its JSON response', async () => {
    const result = {
      projectName: 'Pórtico nieve', client: 'Cliente', location: 'Andorra', summary: 'Pórtico con nieve', code: 'eurocode', structureType: 'portal', materialGrade: 'S275',
      beamSection: 'IPE 300', columnSection: 'HEB 300', span: 8, height: 4, bays: 1, floors: 1, bayWidth: 8, floorHeight: 4, panels: 4, pattern: 'pratt',
      deadLoad: 5, liveLoad: 2, snowLoad: 1.5, windLoad: 10, seismicLoad: 0, assumptions: [], questions: [],
    };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      id: 'chatcmpl_guide', object: 'chat.completion', created: 0, model: 'gpt-test',
      choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify(result), refusal: null }, finish_reason: 'stop' }],
    }), { status: 200, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } })));
    const data = await analyzeProjectBrief({ provider: 'openai', apiKey: 'sk-test' }, 'Necesito un pórtico en Andorra con nieve');
    expect(data.projectName).toBe('Pórtico nieve');
    expect(data.materialGrade).toBe('S275');
    expect(data.snowLoad).toBe(1.5);
  });
});
