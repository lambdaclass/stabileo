import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../../store';
import { setWorkingCountry } from '../../../store/working-country';
import { JURISDICTIONS } from '../../../codes/jurisdictions';
import { gradeById } from '../../../data/structural-grades';
import { toolDefinitions } from '../../capabilities/registry';
import { buildPromptParts } from '../../capabilities/build-model';
import { projectAids } from '../../project-aids';

const COUNTRIES = JURISDICTIONS.map((j) => j.id);
const inCountry = (country: string) => { setWorkingCountry(country); modelStore.clear(); return projectAids(); };
const tools = (country: string) => toolDefinitions('3d', false, true, inCountry(country));
const prompt = (country: string) => buildPromptParts('es', '3d', undefined, undefined, undefined, true, inCountry(country)).system;
const siteOf = (country: string) => {
  const shed = tools(country).find((t) => t.name === 'create_shed') as unknown as { parameters?: { properties: { site: never } }; input_schema?: { properties: { site: never } } };
  return (shed.parameters ?? shed.input_schema)!.properties.site as { properties: Record<string, { description: string }>; required: string[]; description: string };
};

beforeEach(() => { uiStore.analysisMode = 'pro'; historyStore.clear(); });
afterEach(() => setWorkingCountry('AR'));

describe('what the AI is told of the project it works on', () => {
  it.each(COUNTRIES)('in %s it is asked for a site and offered the studied options', (country) => {
    const list = tools(country);
    expect(list.map((t) => t.name)).toEqual(expect.arrayContaining(['knowledge_brief', 'create_shed', 'compare_shed_options', 'create_roof_truss', 'create_building']));
    expect(prompt(country)).toContain('call knowledge_brief');
    expect(prompt(country)).toContain("create_shed's site");
    expect(siteOf(country).required).toContain('place');
    for (const p of Object.values(siteOf(country).properties)) expect(p.description).not.toMatch(/undefined|NaN/);
  });

  it.each(COUNTRIES.filter((c) => c !== 'AR'))('in %s no value is asked for by an Argentine code, and none stands for the project\'s', (country) => {
    expect(JSON.stringify(siteOf(country))).not.toMatch(/CIRSOC|INPRES/);
    const aids = inCountry(country);
    expect(`${aids.roofLive.code} ${aids.concrete} ${Object.values(aids.site.titles).join(' ')}`).not.toMatch(/CIRSOC|INPRES/);
    expect(aids.steelGrade).not.toBe('iram-f24');
    expect(prompt(country)).not.toMatch(/INPRES/);
    expect(JSON.stringify(tools(country))).not.toMatch(/INPRES|CIRSOC 10[24]/);
  });

  it.each(COUNTRIES)('the default steel of %s is a grade the app has', (country) => {
    expect(gradeById(inCountry(country).steelGrade)?.fy).toBeGreaterThan(200);
  });

  it('the values are read in the units and by the names of each code', () => {
    expect(Object.keys(siteOf('US').properties)).toEqual(expect.arrayContaining(['wind_speed_m_s', 'exposure', 'ground_snow_kn_m2', 'sds_g', 'sd1_g']));
    expect(siteOf('US').properties.wind_speed_m_s!.description).toContain('never mph');
    expect(Object.keys(siteOf('GB').properties)).toEqual(expect.arrayContaining(['wind_speed_m_s', 'altitude_m', 'snow_zone']));
    expect(Object.keys(siteOf('GB').properties)).not.toContain('seismic_zone');
    expect(Object.keys(siteOf('BR').properties)).not.toContain('ground_snow_kn_m2');
    expect(Object.keys(siteOf('TR').properties)).not.toContain('wind_speed_m_s');
  });
});
