import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../../store';
import { setWorkingCountry } from '../../../store/working-country';
import { JURISDICTIONS } from '../../../codes/jurisdictions';
import { toolDefinitions } from '../../capabilities/registry';
import { buildPromptParts } from '../../capabilities/build-model';
import { parseShed } from '../../capabilities/parametric';
import { placeGenerated } from '../../generated-place';
import { generatedAssumptions } from '../../assumptions';
import { plainAlternative } from '../alternatives';
import { parseBrief } from '../brief';
import { projectAids, refusalText, steelBasis } from '../project-basis';

const inCountry = (country: string) => { setWorkingCountry(country); modelStore.clear(); return projectAids(); };
const tools = (country: string) => toolDefinitions('3d', false, true, inCountry(country));
const prompt = (country: string) => buildPromptParts('es', '3d', undefined, undefined, undefined, true, inCountry(country)).system;

beforeEach(() => { uiStore.analysisMode = 'pro'; historyStore.clear(); });
afterEach(() => setWorkingCountry('AR'));

describe('what the AI is offered under the project\'s codes', () => {
  it('under the Argentine ones, the studied options and the loads of a site', () => {
    expect(inCountry('AR')).toEqual({ library: true, site: true });
    expect(tools('AR').map((t) => t.name)).toContain('knowledge_brief');
    expect(JSON.stringify(tools('AR').find((t) => t.name === 'create_shed'))).toContain('wind_speed_m_s');
    expect(prompt('AR')).toContain('call knowledge_brief');
    expect(prompt('AR')).toContain("pass it as create_shed's site");
  });

  it.each(['US', 'MX', 'ES', 'GB', 'IN', 'BR'])('under those of %s, neither: no request is spent on an answer the app would refuse', (country) => {
    const list = tools(country);
    expect(list.map((t) => t.name)).not.toContain('knowledge_brief');
    expect(list.map((t) => t.name)).toEqual(expect.arrayContaining(['create_shed', 'compare_shed_options', 'create_roof_truss']));
    expect(JSON.stringify(list)).not.toContain('wind_speed_m_s');
    const text = prompt(country);
    expect(text).not.toContain('call knowledge_brief');
    expect(text).not.toContain("create_shed's site");
    expect(text).toContain('never say the model carries them');
  });

  it.each(JURISDICTIONS.map((j) => j.id))('a shed is built with its loads and combinations on a new project of %s', (country) => {
    inCountry(country);
    const { spec } = parseShed({ span_m: 24, bay_m: 6, frames: 3, clear_height_m: 7, interpretation: 'x' });
    placeGenerated(spec, '2026-12-25T00:00:00Z');
    expect(modelStore.elements.size).toBeGreaterThan(50);
    expect(modelStore.model.loads.length).toBeGreaterThan(0);
    expect(modelStore.model.combinations.length).toBeGreaterThan(0);
  });

  it('a brief that still arrives is built by the generator alone, and says why by the names Regulations shows', () => {
    inCountry('US');
    const basis = steelBasis();
    if (basis.ok) throw new Error('the library covers the codes of the United States');
    expect(refusalText(basis.refusal)).toContain('ASCE');
    expect(refusalText(basis.refusal)).not.toContain('asce7-22-basis');
    const alt = plainAlternative(parseBrief({ kind: 'shed', span_m: 24, length_m: 60, clear_height_m: 7 }));
    placeGenerated(alt.spec, '2026-12-25T00:00:00Z');
    const lateral = generatedAssumptions(alt.spec, '', '', true).find((a) => a.key === 'lateral')!;
    expect(lateral.value).toContain('CIRSOC 102-2025');
    expect(lateral.value).toContain('ASCE');
  });

  it('with the site covered, the assumption still asks where it stands', () => {
    inCountry('AR');
    const alt = plainAlternative(parseBrief({ kind: 'shed', span_m: 24, length_m: 60 }));
    expect(generatedAssumptions(alt.spec, '', '', true).find((a) => a.key === 'lateral')!.value).not.toContain('CIRSOC');
  });
});
